/** Bounded acceptance of the prepared fictional hosted demonstration only.
 * Credentials are read from a private operator file, never printed or saved.
 * No traces, videos, storageState, cookie exports or database credentials.
 * --exercise-application deliberately advances only Taylor's existing first
 * draft or the audit-preserving More information requested repeat state.
 * The operator prepares the next presentation with the reviewed restart.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";

const host = "levytate-wren-git-code-bf86bc-jamesevelynross1-sketchs-projects.vercel.app";
const base = `https://${host}`;
const organisationId = "3fde3629-5fc0-4588-81f4-d2858cd9a24c";
const unrelatedOrganisationId = "ebd1d5a9-c394-4a0f-8c7f-cdac714e6cbf";
const output = "/tmp/levytate-sales-demo-qa";
const applicationId = "sales-demo-taylor-application";
const workflowVersionId = "3758afe2-6259-46bb-b96f-e21988db7e9e";
const peopleIds = ["sales-demo-manager", "sales-demo-employee", "sales-demo-jamie", "sales-demo-riley"];
const roles = [
  { key: "admin", email: "admin.demo@levytate.test", role: "Employer Admin", perspective: "employer_admin" },
  { key: "manager", email: "manager.demo@levytate.test", role: "Line Manager", perspective: "line_manager", guide: "manager-getting-started" },
  { key: "employee", email: "employee.demo@levytate.test", role: "Employee", perspective: "employee", guide: "employee-getting-started" },
];
const exerciseApplication = process.argv.includes("--exercise-application");
const report = { version: 2, host, organisationId, startedAt: new Date().toISOString(), exerciseApplication, checks: [], screenshots: [], modules: [], blockedExternalRequests: [], application: { attempted: false, learnerCreationAttempted: false }, passed: false };
let stage = "validate operator inputs";
let browser;
let deadline;

class AcceptanceFailure extends Error {}
function check(label, value) {
  report.checks.push({ label, passed: Boolean(value) });
  if (!value) throw new AcceptanceFailure(label);
  console.log(`PASS ${label}`);
}
function assertApprovedUrl(value) {
  const url = new URL(value);
  if (url.origin !== base || url.hostname !== host || url.username || url.password) throw new AcceptanceFailure("The URL must use the exact authorised staging host");
  return url;
}
function saveReport() {
  writeFileSync(join(output, "summary.json"), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
}
async function api(page, path, init = {}) {
  const response = await page.request.fetch(`${base}${path}`, { ...init, timeout: 30_000, maxRedirects: 0 });
  const body = await response.json().catch(() => null);
  return { status: response.status(), body, setsCookie: Boolean(response.headers()["set-cookie"]) };
}
async function workspace(page, identity) {
  const result = await api(page, "/api/levytate-workspace");
  if (result.status !== 200 || !result.body?.workspace) throw new AcceptanceFailure(`${identity.key}: workspace API must return an authenticated workspace`);
  const value = result.body.workspace;
  if (value.meta?.organisationId !== organisationId || value.meta?.userRole !== identity.role || value.meta?.userEmail !== identity.email) {
    throw new AcceptanceFailure(`${identity.key}: canonical organisation, role and identity must match the prepared demo`);
  }
  return value;
}
async function waitApp(page) {
  await page.waitForLoadState("domcontentloaded");
  assertApprovedUrl(page.url());
  await page.getByTestId("workspace-header-name").waitFor({ state: "visible", timeout: 30_000 });
  await page.getByTestId("demo-mode-indicator").waitFor({ state: "visible", timeout: 30_000 });
}
async function openModule(page, identity, module) {
  stage = `${identity.key}: open ${module}`;
  await page.goto(`${base}/levytate/app?${new URLSearchParams({ module })}`, { waitUntil: "domcontentloaded" });
  await waitApp(page);
  const current = assertApprovedUrl(page.url());
  check(`${identity.key}: ${module} route is retained`, current.pathname === "/levytate/app" && current.searchParams.get("module") === module);
  await workspace(page, identity);
  report.modules.push({ role: identity.role, module });
}
async function expandGuide(page, identity) {
  if (!identity.guide) return;
  const guide = page.getByTestId(identity.guide);
  await guide.waitFor({ state: "visible" });
  if (await guide.getAttribute("open") === null) await guide.locator("summary").click();
  check(`${identity.key}: getting started guide is expanded`, await guide.getAttribute("open") !== null);
}
async function capture(page, identity, name, width) {
  stage = `${identity.key}: capture ${name} at ${width}`;
  const current = assertApprovedUrl(page.url());
  check(`${identity.key}: screenshot is on a safe app route`, current.pathname === "/levytate/app" && !current.searchParams.has("token_hash") && !current.searchParams.has("x-vercel-protection-bypass") && !current.hash);
  await workspace(page, identity);
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  await page.evaluate(async () => { await document.fonts.ready; await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))); window.scrollTo(0, 0); });
  const layout = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  const filename = `${identity.key}-${name}-${width}.png`;
  await page.screenshot({ path: join(output, filename), fullPage: true, animations: "disabled" });
  report.screenshots.push({ filename, role: identity.role, width, documentWidth: layout.scroll });
  check(`${identity.key}: ${name} has no document overflow at ${width}`, layout.scroll <= layout.viewport + 1);
}
async function signIn(context, identity, credentials) {
  stage = `${identity.key}: sign in through the actual login form`;
  const page = await context.newPage();
  if (credentials.share_url) await page.goto(credentials.share_url, { waitUntil: "domcontentloaded" });
  await page.goto(`${base}/levytate/login`, { waitUntil: "domcontentloaded" });
  assertApprovedUrl(page.url());
  await page.getByRole("button", { name: "Internal demonstration access", exact: true }).click();
  const form = page.locator("form").filter({ has: page.getByLabel("Internal access code", { exact: true }) });
  await form.getByLabel("Work email", { exact: true }).fill(identity.email);
  await form.getByLabel("Internal access code", { exact: true }).fill(credentials.access_code);
  const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/levytate-beta-login" && response.request().method() === "POST").catch(() => null);
  await form.getByRole("button", { name: "Open demonstration", exact: true }).click();
  const response = await responsePromise;
  check(`${identity.key}: UI login succeeds`, response?.status() === 200);
  await page.waitForURL((url) => url.origin === base && url.pathname === "/levytate/app", { timeout: 30_000 });
  await waitApp(page);
  return page;
}
async function checkScope(page, identity) {
  const value = await workspace(page, identity);
  check(`${identity.key}: canonical role and demo tenant`, true);
  const employees = value.data?.employees;
  check(`${identity.key}: employee data is present and confined to the fictional fixture`, Array.isArray(employees) && employees.length > 0 && employees.every((person) => peopleIds.includes(person.id)));
  if (identity.key === "employee") {
    check("employee: only Taylor's People record is returned", employees.length === 1 && employees[0].id === "sales-demo-employee" && employees[0].email === identity.email);
    check("employee: no other person's applications are returned", value.data.applications.every((item) => item.employeeId === "sales-demo-employee"));
  }
  if (identity.key === "manager") {
    check("manager: only own record and direct reports are returned", employees.some((person) => person.id === "sales-demo-manager") && employees.every((person) => person.id === "sales-demo-manager" || person.managerId === "sales-demo-manager"));
    check("manager: the three prepared direct reports are visible", employees.filter((person) => person.managerId === "sales-demo-manager").length === 3);
  }
  const switcher = await api(page, "/api/levytate-demo-perspective");
  check(`${identity.key}: role switcher is active for exactly three roles`, switcher.status === 200 && switcher.body?.switcher?.requiresReauthentication === false && JSON.stringify(switcher.body.switcher.options.map((option) => option.role)) === JSON.stringify(roles.map((role) => role.role)));
  const crossTenant = await api(page, "/api/levytate-workspace", { headers: { "X-LevyTate-Organisation": unrelatedOrganisationId } });
  check(`${identity.key}: unrelated employer scope is rejected`, crossTenant.status === 409);
  return value;
}
async function switchInUi(page, target) {
  stage = `account menu: switch to ${target.role}`;
  await page.getByRole("button", { name: "Open account menu", exact: true }).click();
  const navigation = page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame(), timeout: 30_000 }).catch(() => null);
  await page.getByRole("menuitemradio", { name: new RegExp(`^${target.role}`) }).click();
  check(`account menu: ${target.role} reload completes`, Boolean(await navigation));
  await waitApp(page);
  await workspace(page, target);
  check(`account menu: ${target.role} switch is canonical`, true);
}
async function waitApplication(page, identity, predicate, label) {
  const until = Date.now() + 30_000;
  while (Date.now() < until) {
    const value = await workspace(page, identity);
    const application = value.data.applications.find((item) => item.id === applicationId);
    if (application && predicate(application)) { check(label, true); return application; }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new AcceptanceFailure(label);
}
async function checkFinanceEvidence(page) {
  stage = "admin: verify the visible fictional finance balance";
  const balance = page.getByTestId("levy-funding-planner").getByText("Latest evidenced DAS balance", { exact: true }).locator("..");
  await balance.getByText("£138,000", { exact: true }).waitFor({ state: "visible" });
  await balance.getByText(/^Evidence: 2026-11-26(?: · historical)?$/).waitFor({ state: "visible" });
  check("admin: Finance visibly reports £138,000 with evidence dated 26 November 2026", true);
}
async function checkRileyEvidence(page, identity) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openModule(page, identity, "Learners");
  stage = "admin: verify Riley's existing enrolled learner evidence";
  const row = page.getByTestId("learner-row").filter({ has: page.getByText("Riley Bennett", { exact: true }) });
  const status = row.getByTestId("learner-status-badge");
  await status.waitFor({ state: "visible" });
  check("admin: Riley is visibly Enrolled in the learner list", (await status.innerText()).trim() === "Enrolled");
  await row.getByTestId("learner-open-record").click();
  await page.getByRole("heading", { name: "Riley Bennett", exact: true }).waitFor({ state: "visible" });
  await page.getByRole("img", { name: "Learning progress: 22% actual, 25% target", exact: true }).waitFor({ state: "visible" });
  const progress = page.getByRole("heading", { name: "Progress", exact: true }).locator("../..");
  await progress.getByText("Riley has completed the first reporting project and is preparing evidence for the next review.", { exact: true }).waitFor({ state: "visible" });
  check("admin: Riley visibly has 22% actual progress against 25% target and the recorded project evidence", true);
  const checkIn = page.getByRole("heading", { name: "Manager check-in", exact: true }).locator("../..");
  const details = checkIn.locator("details");
  if (await details.getAttribute("open") === null) await details.locator("summary").click();
  await checkIn.getByText("Sam Carter", { exact: true }).waitFor({ state: "visible" });
  await checkIn.getByText("Fictional check-in: learning is relevant to the workplace reporting project.", { exact: true }).waitFor({ state: "visible" });
  await checkIn.getByText("Continue regular manager support.", { exact: true }).waitFor({ state: "visible" });
  check("admin: Riley's visible manager check-in names Sam and shows the recorded support", true);
  for (const width of [1440, 390]) await capture(page, identity, "riley-learner", width);
}
async function approve(page, identity, module, dialogName, note) {
  await openModule(page, identity, module);
  stage = `${identity.key}: review Taylor's existing application`;
  const before = (await workspace(page, identity)).data.applications.find((item) => item.id === applicationId);
  check(`${identity.key}: approval uses Taylor's active pinned workflow`, before?.workflow?.instance?.state === "active" && before.workflow.instance.workflowVersionId === workflowVersionId && before.currentOwner === identity.role);
  if (identity.key === "manager") {
    await page.locator("article").filter({ has: page.getByRole("heading", { name: "Taylor Reed", exact: true }) }).getByRole("button", { name: "Review application", exact: true }).click();
  } else {
    await page.getByRole("row").filter({ hasText: "Taylor Reed" }).getByRole("button", { name: "View", exact: true }).click();
  }
  const dialog = page.getByRole("dialog", { name: dialogName, exact: true });
  await dialog.waitFor({ state: "visible" });
  await dialog.getByLabel("Decision note", { exact: true }).fill(note);
  await capture(page, identity, "taylor-decision", 1440);
  const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/levytate-application-workflows" && response.request().method() === "POST").catch(() => null);
  const navigation = page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame(), timeout: 30_000 }).catch(() => null);
  await dialog.getByRole("button", { name: "Approve", exact: true }).click();
  const response = await responsePromise;
  check(`${identity.key}: actual workflow approval is accepted`, response?.status() === 200);
  const command = response.request().postDataJSON();
  check(`${identity.key}: approval sends the current revision and workflow lock`, command?.applicationId === applicationId && command.expectedRevision === before.revision && command.expectedLockVersion === before.workflow.instance.lockVersion);
  check(`${identity.key}: decision reload completes`, Boolean(await navigation));
  await waitApp(page);
}

try {
  mkdirSync(output, { recursive: true, mode: 0o700 });
  if (process.argv.slice(2).some((argument) => argument !== "--exercise-application")) throw new AcceptanceFailure("Only --exercise-application is supported");
  const credentialFile = process.env.LEVYTATE_DEMO_CREDENTIAL_FILE;
  if (!credentialFile || !isAbsolute(credentialFile)) throw new AcceptanceFailure("A private absolute credential-file path is required");
  const credentials = JSON.parse(readFileSync(credentialFile, "utf8"));
  if (typeof credentials.access_code !== "string" || !credentials.access_code.trim() || credentials.access_code.length > 1024) throw new AcceptanceFailure("The private file must contain a non-empty demo access code");
  if (credentials.share_url) assertApprovedUrl(credentials.share_url);
  const moduleName = process.env.LEVYTATE_PLAYWRIGHT_MODULE || "playwright";
  const { chromium } = await import(isAbsolute(moduleName) ? pathToFileURL(moduleName).href : moduleName);
  browser = await chromium.launch({ headless: true, executablePath: process.env.LEVYTATE_CHROMIUM_EXECUTABLE || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  deadline = setTimeout(() => { stage = "bounded acceptance deadline exceeded"; void browser.close(); }, 12 * 60 * 1000);
  const sessions = {};
  for (const identity of roles) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "en-GB", timezoneId: "Europe/London", reducedMotion: "reduce", serviceWorkers: "block" });
    // Keep every browser request on the authorised staging origin. Public-site
    // links, prefetches and third-party assets must not leave this test boundary.
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== base) {
        report.blockedExternalRequests.push({ host: url.hostname, method: request.method(), type: request.resourceType() });
        return route.abort("blockedbyclient");
      }
      // Inspect redirects before the browser follows them: an allowed public
      // information path can otherwise redirect to the production website.
      let response;
      try { response = await route.fetch({ maxRedirects: 0, timeout: 30_000 }); }
      catch { return route.abort("failed"); }
      const location = response.headers().location;
      if (location && new URL(location, request.url()).origin !== base) {
        report.blockedExternalRequests.push({ host: new URL(location, request.url()).hostname, method: request.method(), type: request.resourceType(), redirectedFrom: url.pathname });
        return route.fulfill({ status: 204, headers: { "cache-control": "no-store" }, body: "" });
      }
      await route.fulfill({ response });
    });
    context.setDefaultTimeout(20_000);
    context.setDefaultNavigationTimeout(45_000);
    const page = await signIn(context, identity, credentials);
    const value = await checkScope(page, identity);
    sessions[identity.key] = { context, page, identity, initialWorkspace: value };
  }
  const { admin, manager, employee } = sessions;
  stage = "reject out-of-scope demo-code and role requests";
  for (const email of ["hello@levytate.co.uk", "unrelated.demo@levytate.test"]) {
    const denied = await api(admin.page, "/api/levytate-beta-login", { method: "POST", headers: { origin: base }, data: { email, code: credentials.access_code } });
    check(`demo code cannot authenticate ${email}`, denied.status === 403 && !denied.setsCookie);
  }
  const forged = await api(admin.page, "/api/levytate-demo-perspective", { method: "POST", headers: { origin: base }, data: { perspective: "platform_admin" } });
  check("arbitrary persona switching is rejected", forged.status === 400 && !forged.setsCookie);
  const crossOrigin = await api(admin.page, "/api/levytate-demo-perspective", { method: "POST", headers: { origin: "https://unrelated.invalid" }, data: { perspective: "employee" } });
  check("cross-origin persona switching is rejected", crossOrigin.status === 403 && !crossOrigin.setsCookie);
  for (const identity of [roles[1], roles[2], roles[0]]) await switchInUi(admin.page, identity);
  await workspace(manager.page, manager.identity);
  await workspace(employee.page, employee.identity);
  check("role switching does not change the separate manager or employee sessions", true);

  for (const { page, identity } of Object.values(sessions)) {
    await openModule(page, identity, "Home");
    await expandGuide(page, identity);
    for (const width of [1440, 390]) await capture(page, identity, "home", width);
  }
  for (const [session, module, name] of [
    [admin, "Finance", "finance"], [employee, "My Programme", "my-programme"],
    [employee, "My Application", "my-application"], [manager, "My Team", "my-team"], [manager, "Approvals", "approvals"],
  ]) {
    await session.page.setViewportSize({ width: 1440, height: 1000 });
    await openModule(session.page, session.identity, module);
    if (module === "Finance") await checkFinanceEvidence(session.page);
    for (const width of [1440, 390]) await capture(session.page, session.identity, name, width);
  }
  await checkRileyEvidence(admin.page, admin.identity);
  await admin.page.setViewportSize({ width: 1440, height: 1000 });
  await openModule(admin.page, admin.identity, "Home");
  stage = "admin: review the setup wizard";
  const reviewSetup = admin.page.getByRole("button", { name: "Review setup", exact: true });
  if (await reviewSetup.isVisible()) await reviewSetup.click();
  await admin.page.getByTestId("blank-employer-home").waitFor({ state: "visible" });
  for (const width of [1440, 390]) await capture(admin.page, admin.identity, "setup-review", width);

  if (exerciseApplication) {
    stage = "guard Taylor's first-run or prepared repeat state before the optional application exercise";
    const initial = await workspace(employee.page, employee.identity);
    const starting = initial.data.applications.find((item) => item.id === applicationId);
    check("Taylor has only the fixed prepared application, owned by Employee, with a current revision", initial.data.applications.length === 1 && starting?.employeeId === "sales-demo-employee" && starting.apprenticeshipStandardId === "ST0118" && starting.currentOwner === "Employee" && Number.isSafeInteger(starting.revision) && starting.revision >= 0);
    const instance = starting.workflow?.instance;
    const firstRun = starting.status === "Draft" && !starting.workflow;
    const repeat = starting.status === "More information requested" && starting.workflow?.version?.id === workflowVersionId && instance?.organisationId === organisationId && instance.applicationId === applicationId && instance.workflowVersionId === workflowVersionId && instance.state === "needs_information" && instance.currentStepId === "line-manager-review" && instance.returnStepId === "line-manager-review" && Number.isSafeInteger(instance.lockVersion) && instance.lockVersion >= 1;
    check("Taylor starts in the original Draft or the exact audit-preserving repeat state", firstRun || repeat);
    check("Taylor has no learner or enrolment record before the application exercise", !initial.data.learnerRecords.some((record) => record.employeeId === "sales-demo-employee" || record.applicationId === applicationId) && !initial.data.enrolments.some((record) => record.employeeId === "sales-demo-employee" || record.applicationId === applicationId));
    const submitLabel = repeat ? "Respond and resubmit" : "Submit application";
    report.application = { attempted: true, applicationId, startingStatus: starting.status, startingRevision: starting.revision, repeatPresentation: Boolean(repeat), startingWorkflowLock: instance?.lockVersion ?? null, learnerCreationAttempted: false, operatorResetRequired: true };
    saveReport();
    for (const session of Object.values(sessions)) await session.page.setViewportSize({ width: 1440, height: 1000 });
    await openModule(employee.page, employee.identity, "My Application");
    stage = `employee: ${repeat ? "respond and resubmit" : "submit"} Taylor's existing application once`;
    const submitResponse = employee.page.waitForResponse((response) => new URL(response.url()).pathname === "/api/levytate-workspace" && response.request().method() === "POST").catch(() => null);
    await employee.page.getByRole("button", { name: submitLabel, exact: true }).click();
    const response = await submitResponse;
    check(`employee: actual ${repeat ? "resubmission" : "application submission"} is accepted`, response?.status() === 200);
    const command = response.request().postDataJSON();
    check("employee: submission sends the fixed application and current revision", command?.type === "saveApplication" && command.application?.id === applicationId && command.expectedRevision === starting.revision);
    if (repeat) check("employee: resubmission carries the existing workflow lock used by expectedLockVersion", command.application.workflow?.instance?.id === instance.id && command.application.workflow.instance.lockVersion === instance.lockVersion);
    const submitted = await waitApplication(employee.page, employee.identity, (item) => ["Submitted to Line Manager", "Awaiting Manager Review"].includes(item.status) && item.currentOwner === "Line Manager" && item.workflow?.instance?.state === "active" && item.workflow.instance.currentStepId === "line-manager-review" && item.workflow.instance.workflowVersionId === workflowVersionId && item.revision > starting.revision, "employee submission is persisted for the configured manager review");
    if (repeat) check("employee: repeat preserves the same instance and advances its workflow lock", submitted.workflow.instance.id === instance.id && submitted.workflow.instance.lockVersion === instance.lockVersion + 1 && !submitted.workflow.instance.returnStepId);
    await approve(manager.page, manager.identity, "Approvals", "Line Manager review", "Fictional live demonstration: role fit, protected learning time and manager support reviewed.");
    await waitApplication(admin.page, admin.identity, (item) => item.currentOwner === "Employer Admin" && item.workflow?.instance?.currentStepId === "employer-final-approval", "manager approval is persisted for Employer Admin final review");
    await approve(admin.page, admin.identity, "Applications", "Employer Admin final approval", "Fictional live demonstration: employer review complete. Approved for enrolment checks; no learner record or training start created.");
    await employee.page.reload({ waitUntil: "domcontentloaded" });
    await waitApp(employee.page);
    const final = await waitApplication(employee.page, employee.identity, (item) => item.status === "Approved for Enrolment" && item.currentOwner === "Provider Partner", "employee sees Approved for Enrolment after reload");
    report.application.finalStatus = final.status;
    report.application.finalOwner = final.currentOwner;
    report.application.operatorResetRequired = true;
    report.application.nextPresentationStartsWith = "More information requested";
    for (const width of [1440, 390]) await capture(employee.page, employee.identity, "application-approved", width);
  }
  report.passed = true;
} catch (error) {
  report.failure = { stage, message: error instanceof AcceptanceFailure ? error.message : "Browser step failed; no transport, credential or cookie details were logged." };
  process.exitCode = 1;
  console.error(`FAIL ${stage}: ${report.failure.message}`);
} finally {
  if (deadline) clearTimeout(deadline);
  if (browser) await browser.close().catch(() => {});
  report.finishedAt = new Date().toISOString();
  mkdirSync(output, { recursive: true, mode: 0o700 });
  saveReport();
  console.log(JSON.stringify({ passed: report.passed, checks: report.checks.length, screenshots: report.screenshots.length, exerciseApplication, summary: join(output, "summary.json") }));
}
