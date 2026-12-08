import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { chromium } from "playwright";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { waitForCapturedLink } from "./release-captured-auth-link.mjs";

import { completeEmployerSetup } from "./release-employer-setup-browser.mjs";

const root = process.env.RELEASE_LOCAL_RUNTIME;
if (!/^\/tmp\/levytate-release-runtime\.[a-zA-Z0-9]+$/.test(root ?? "") || process.env.VERCEL_ENV) throw Error("Disposable local runtime required");
const state = JSON.parse(readFileSync(root + "/private-stack-state.json","utf8"));
const fixture = JSON.parse(readFileSync(root + "/fixture-manifest.json","utf8"));
const db = new URL(state.env.DB_URL), mailpit = new URL(state.env.MAILPIT_URL);
if (!fixture.synthetic || fixture.environment !== "local" || !/^[a-f0-9-]{36}$/.test(fixture.run)
  || [db,mailpit,new URL(state.env.API_URL)].some(url=>url.hostname !== "127.0.0.1")) throw Error("Fictional loopback fixture required");
const email = `release.${fixture.run}.platform@example.test`;
const app = "http://localhost:3107";
function sql(input) {
  const result = spawnSync(process.env.RELEASE_PSQL ?? "/usr/bin/psql",["-XAtq","-v","ON_ERROR_STOP=1"],{
    input, encoding:"utf8", env:{...process.env,PGHOST:db.hostname,PGPORT:db.port,PGUSER:db.username,PGPASSWORD:db.password,PGDATABASE:db.pathname.slice(1)},
  });
  if (result.status !== 0) throw Error("Synthetic platform schema or fixture failed");
  return result.stdout.trim();
}
sql(readFileSync("supabase/pilot-migrations/20261208140000_platform_administrator_identity.sql","utf8"));
sql(readFileSync("supabase/pilot-migrations/20261208141000_platform_session_liveness.sql","utf8"));
sql(readFileSync("supabase/pilot-migrations/20261208143000_email_callback_receipts.sql","utf8"));
sql(readFileSync("supabase/pilot-migrations/20261208183500_employer_lead_setup_profile.sql","utf8"));
sql(readFileSync("supabase/pilot-migrations/20261208193000_hr_directory_import.sql","utf8"));
sql("notify pgrst, 'reload schema'");
sql(`insert into public.levytate_organisations(name,slug,workspace_template) values('Synthetic platform','levytate-internal','levytate-platform') on conflict(slug) do nothing;
insert into public.levytate_users(organisation_id,email,display_name,role,access_level,active,auth_binding_status)
select id,'${email}','Synthetic platform admin','Platform Admin','beta_admin',true,'pending' from public.levytate_organisations where slug='levytate-internal';`);

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/,"").toUpperCase()].map(char=>{
    const index=alphabet.indexOf(char); if(index<0) throw Error("Invalid synthetic authenticator setup");
    return index.toString(2).padStart(5,"0");
  }).join("");
  const key=Buffer.from((bits.match(/.{8}/g)??[]).map(byte=>parseInt(byte,2)));
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const hash=createHmac("sha1",key).update(counter).digest();
  return String((hash.readUInt32BE(hash[hash.length-1]&15)&0x7fffffff)%1000000).padStart(6,"0");
}
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
class CheckFailure extends Error {}
function check(ok,label) { if(!ok) throw new CheckFailure(label); console.log("PASS platform administration: "+label); }
const post=(path,data)=>context.request.post(app+path,{data,headers:{Origin:app}});
let phase="local email request";
try {
  const after=Date.now();
  check((await post("/api/levytate-auth/request",{email})).ok(),"designated sign-in accepted");
  const link = await waitForCapturedLink(mailpit.origin,email,app,after,new URL(state.env.API_URL).origin);
  // Never print or retain an action link, TOTP key, code or session cookie.
  phase="email confirmation";
  await page.goto(link);
  await page.getByLabel("Invited email address").waitFor();
  check(new URL(page.url()).hash === "", "hosted link credentials removed from browser address");
  check((await context.request.get(app+"/api/levytate-platform/workspaces")).status()===401, "opening provider link alone grants no access");
  await page.getByLabel("Invited email address").fill("different@example.test");
  await page.getByRole("button",{name:"Continue securely"}).click();
  await page.getByText("Check the invited address or request a fresh sign-in link.").waitFor();
  check(true, "different email cannot complete the handoff");
  await page.getByLabel("Invited email address").fill(email);
  await page.getByRole("button",{name:"Continue securely"}).click();
  await page.waitForURL(url=>url.pathname==="/levytate/platform/verify");
  check(new URL(page.url()).pathname==="/levytate/platform/verify","email proof leads to authenticator");
  check((await context.request.get(app+"/api/levytate-platform/workspaces")).status()===401,"client directory requires second factor");
  check(sql(`select not public.levytate_claim_email_callback(s.id,u.id,repeat('0',64)) from auth.sessions s join auth.users u on u.id=s.user_id where u.email='${email}' order by s.created_at desc limit 1`) === "t", "confirmed email session cannot be claimed by a second browser");
  phase="recovering a verified email with a pending platform designation";
  await context.clearCookies();
  await page.goto(app + "/levytate/auth/callback?utm_source=mail");
  await page.getByText("This link is incomplete or has expired. Request a fresh sign-in link.").waitFor();
  check(true, "missing credentials explain how to recover even with email tracking parameters");
  const retryAfter = Date.now();
  check((await post("/api/levytate-auth/request", {email})).ok(), "confirmed owner can request sign-in while MFA enrolment is pending");
  const retryLink = await waitForCapturedLink(mailpit.origin,email,app,retryAfter,new URL(state.env.API_URL).origin,"magiclink");
  await page.goto(retryLink);
  await page.getByLabel("Invited email address").fill(email);
  await page.getByRole("button",{name:"Continue securely"}).click();
  await page.waitForURL(url=>url.pathname==="/levytate/platform/verify");
  check((await context.request.get(app+"/api/levytate-platform/workspaces")).status()===401, "fresh magic link restores the pending MFA challenge without administrator access");
  phase="authenticator enrolment";
  const enrolled = page.waitForResponse(r => r.url().endsWith("/api/levytate-auth/platform-verification") && r.request().method() === "POST", {timeout:30000});
  await page.getByRole("button",{name:"Continue with authenticator"}).click();
  const begin = await enrolled;
  if (!begin.ok()) {
    const {message, reference} = await begin.json().catch(() => ({}));
    const labels = new Map([
      ["Authenticator verification is disabled in the identity provider. Contact the platform owner.", "provider-setting"],
      ["The platform designation is unavailable.", "designation"],
      ["Verification failed. Check your code or sign in again.", "provider-denied"],
      ["This request did not originate from this application. Reload and try again.", "origin"],
      ["Sign in again to start verification.", "challenge-cookie"],
      ["Administrator verification is temporarily unavailable. Sign in again if the problem persists.", "dependency"],
    ]);
    // Inspect only this disposable fixture. Emit HTTP statuses and data shapes.
    const challengeCookie = (await context.cookies(app)).find(c => c.name === "levytate_platform_verification");
    if (challengeCookie) {
      const headers = {apikey: state.env.ANON_KEY, Authorization: "Bearer "+challengeCookie.value, "Content-Type":"application/json"};
      const userProbe = await fetch(state.env.API_URL+"/auth/v1/user", {headers, redirect:"manual"});
      const u = await userProbe.json().catch(() => ({}));
      const factorProbe = await fetch(state.env.API_URL+"/auth/v1/factors", {headers, method:"POST", redirect:"manual",body:JSON.stringify({factor_type:"totp",issuer:"LevyTate",friendly_name:"Synthetic diagnostic"})});
      const f = await factorProbe.json().catch(() => ({}));
      console.log("Local provider diagnostic", {userStatus:userProbe.status, ownerMatches:u.email===email, enrolmentStatus:factorProbe.status,
        hasSetupKey:typeof f.totp?.secret==="string", hasRedirect:factorProbe.headers.has("location"), disabled:f.error_code==="mfa_totp_enroll_not_enabled"});
    }
    throw new CheckFailure("enrolment HTTP "+begin.status()+" "+(labels.get(message) ?? "other")+" "+(/^(identity|enrolment|challenge)-(connection|provider|rejected)$|^(security-controls|directory|verification)$/.test(reference ?? "") ? reference : "unspecified"));
  }
  check(true, "authenticator enrolment response received");
  const qrImage = page.getByRole("img", {name:"LevyTate authenticator setup QR code"});
  await qrImage.waitFor();
  check(!await page.locator("code").isVisible(), "manual authenticator key stays hidden on first display");
  // Decode only pixels from the fictional browser in memory. Never persist this image or URI.
  const pixels = PNG.sync.read(await qrImage.screenshot({timeout:15000}));
  const scanned = jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
  if (!scanned) throw new CheckFailure("authenticator QR could not be scanned");
  const account = new URL(scanned.data);
  const setup = account.searchParams.get("secret");
  check(account.protocol === "otpauth:" && account.hostname === "totp" && account.searchParams.get("issuer") === "LevyTate"
    && decodeURIComponent(account.pathname) === "/LevyTate:"+email && /^[A-Z2-7]+$/.test(setup ?? ""), "displayed QR scans as the invited LevyTate authenticator account");
  await page.getByText("Can’t scan? Enter a setup key").click();
  check(await page.locator("code").innerText() === setup, "manual fallback matches the scanned factor");
  await page.getByLabel("Six-digit code").fill(totp(setup));
  const verified=page.waitForResponse(r=>r.url().endsWith("/api/levytate-auth/platform-verification")&&r.request().method()==="POST");
  await page.getByRole("button",{name:"Verify and open administration"}).click();
  const verifiedResponse = await verified;
  if (!verifiedResponse.ok()) {
    const result = await verifiedResponse.json().catch(() => ({}));
    const ref = /^(directory|verification|security-controls|challenge-provider|challenge-rejected)$/.test(result.reference ?? "") ? result.reference : "unspecified";
    throw new CheckFailure("verification HTTP "+verifiedResponse.status()+" "+ref);
  }
  check(true,"authenticator verified and privileged session issued");
  phase="client administration";
  check((await context.request.get(app+"/api/levytate-platform/workspaces")).ok(),"verified administrator can list clients");
  let clientLead;
  for (const label of ["alpha","bravo"]) {
    const response=await post("/api/levytate-platform/workspaces",{action:"create_workspace",requestId:randomUUID(),name:"Synthetic "+label,workspaceName:label,primaryContact:"Synthetic lead",contactEmail:`release.${fixture.run}.${label}@example.test`,initialRole:"Apprenticeship Lead"});
    check(response.status()===201,`administrator creates separate ${label} workspace`);
    const {workspace}=await response.json();
    if (label === "alpha") clientLead = workspace.users[0];
    check(workspace.users.length===1&&!workspace.users[0].active&&workspace.users[0].invitationStatus==="not_requested","new client account remains invitation gated");
  }
  phase="fictional customer invitation";
  const customerAfter = Date.now();
  const sent = await post("/api/levytate-platform/workspaces",{action:"invite_user",userId:clientLead.id,
    requestId:randomUUID(),expectedGeneration:clientLead.invitationGeneration});
  check(sent.ok(), "administrator-issued customer invitation captured locally");
  const customerLink = await waitForCapturedLink(mailpit.origin,clientLead.email,app,customerAfter,new URL(state.env.API_URL).origin);
  const customer = await browser.newContext();
  try {
    const clientPage = await customer.newPage();
    await clientPage.goto(customerLink);
    await clientPage.getByLabel("Invited email address").fill(clientLead.email);
    await clientPage.getByRole("button",{name:"Continue securely"}).click();
    await clientPage.waitForURL(url=>url.pathname==="/levytate/accept-terms");
    check(true,"customer invitation establishes the invited employer session at its terms gate");
    check((await customer.request.get(app+"/api/levytate-platform/workspaces")).status() !== 200,"client has no platform directory access");
    check(sql(`select count(*) from public.levytate_users where id='${clientLead.id}' and role='Apprenticeship Lead' and auth_binding_status='bound' and invitation_status='consumed'`)==="1","invitation consumed for the exact customer membership");
    phase="all six employer setup steps as the invited Lead";
    const identityCounts = () => sql("select (select count(*) from auth.users)::text || '/' || count(*)::text || '/' || coalesce(sum(invitation_generation),0)::text from public.levytate_users");
    const beforePeopleImport = identityCounts();
    await completeEmployerSetup(clientPage,app,clientLead.email);
    check(identityCounts()===beforePeopleImport,"150-row HR import and repeat uploads preserve authentication accounts and invitations");
    check(sql(`select count(*) from public.levytate_employees e join public.levytate_employees m on m.organisation_id=e.organisation_id and m.id=e.manager_id
      where e.hr_external_ids->>'hibob'='B003' and m.hr_external_ids->>'hibob'='B002'`)==="1","HR manager change persists on the existing employee");

    if (!/^[a-f0-9-]{36}$/i.test(clientLead.id)) throw Error("Expected synthetic Lead UUID");
    sql(readFileSync("tests/employer-setup-permissions.sql","utf8").replace("LEAD_ID",clientLead.id));
    check(true,"database rejects Employee, Line Manager and cross-employer profile changes");
    check(true,"Lead completes all six employer setup steps and the dashboard survives reload");
    check((await customer.request.get(app+"/api/levytate-platform/workspaces")).status() !== 200,"completed setup preserves employer-only scope");
  } finally { await customer.close(); }
  const refresh=await post("/api/levytate-auth/session",{});
  check(refresh.ok(),"refreshed session retains verified administrator scope");
  // Exercise the normal application page on loopback, where /app is a production-host rewrite.
  await page.goto(app+"/levytate/app?module=Home");
  await page.getByRole("heading",{name:"Client workspaces",exact:true}).waitFor({timeout:30000});
  await page.getByText("Synthetic alpha",{exact:true}).first().waitFor({timeout:30000});
  check(true,"client directory renders through the application");
  sql(`update public.levytate_users set active=false where email='${email}';`);
  check((await context.request.get(app+"/api/levytate-platform/workspaces")).status()===401,"revocation blocks existing administrator session");
} catch (error) {
  // Playwright diagnostics can include one-use callback URLs.
  console.error("FAIL platform administration at "+phase+" ("+(error instanceof CheckFailure ? error.message : error.name)+")");
  process.exitCode=1;
} finally { await browser.close(); }
