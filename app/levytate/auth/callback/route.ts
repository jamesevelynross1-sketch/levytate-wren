import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { confirmationPage } from "@/lib/server/levytate-email-confirmation";
import { readBrowserJson, requireActionKeys, ClientRequestError } from "@/lib/server/levytate-request-boundary";
import { platformChallengeCookie, platformVerifyPath } from "@/lib/server/levytate-platform-auth";
import { NextResponse } from "next/server";
import { levytateBetaSessionCookie, levytateBetaSessionMaxAge, readLevyTateBetaSession } from "@/lib/levytate/config/beta-access";
import { levyTateAppHomePath, levyTateEmployerSignInPath, requestHostname } from "@/lib/levytate/hosts";
import { levytateAuthCookieMaxAge, levytateSupabaseAccessCookie, levytateSupabaseRefreshCookie, verifyEmployerMagicLink, verifyHostedEmailSession, LevyTateAuthError } from "@/lib/server/levytate-auth";
import { setLevyTateAuthCookies } from "@/lib/server/levytate-auth-cookies";
import { checkCallbackAttemptLimit, recordInvalidCallback } from "@/lib/server/levytate-auth-rate-limit";
import { AuthenticationDependencyError } from "@/lib/server/levytate-auth-provider-request";
import { getCoreEarlyAccessPolicy } from "@/lib/levytate/core-early-access-policy";
import { normaliseMvpUserRole } from "@/lib/levytate/mvp/rbac";
import { getTermsGateState } from "@/lib/server/levytate-early-access-terms";
import { applicationRequestUrl } from "@/lib/server/levytate-request-origin";

export async function GET(request: Request) {
  let url: URL;
  try { url = applicationRequestUrl(request); }
  catch { return NextResponse.json({ message: "Unrecognised application host." }, { status: 403 }); }
  if (!url.searchParams.has("token_hash")) {
    const page = confirmationPage();
    const existing = (await cookies()).get(handoffCookie())?.value;
    const nonce = existing && /^[0-9a-f]{64}$/.test(existing) ? existing : randomBytes(32).toString("hex");
    setLevyTateAuthCookies(page, request.headers.get("host"), [{name:handoffCookie(),value:nonce,maxAge:900,sameSite:"strict"}]);
    return page;
  }
  return complete(request, url, url.searchParams.get("token_hash") ?? "", () =>
    verifyEmployerMagicLink(url.searchParams.get("token_hash") ?? "", url.searchParams.get("type") ?? "email"));
}

function handoffCookie() {
  return process.env.NODE_ENV === "production" ? "__Host-levytate_email_confirmation" : "levytate_email_confirmation";
}

export async function POST(request: Request) {
  try {
    const url = applicationRequestUrl(request);
    const body = await readBrowserJson(request, 16384);
    const nonce = (await cookies()).get(handoffCookie())?.value ?? "";
    if (!/^[0-9a-f]{64}$/.test(nonce)) return failureMessage("Reopen your email link in this browser.", 401);
    if (typeof body.email !== "string" || body.email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email))
      return failureMessage("Enter the email address that received this link.", 400);
    const email = body.email;
    if ("tokenHash" in body) {
      requireActionKeys(body, ["tokenHash", "type", "email"]);
      const {tokenHash, type} = body;
      if (typeof type !== "string" || typeof tokenHash !== "string" || !/^[a-zA-Z0-9_-]{16,512}$/.test(tokenHash))
        return failureMessage("Request a fresh sign-in link.", 400);
      return await complete(request, url, tokenHash, () => verifyEmployerMagicLink(tokenHash, type, email));
    }
    requireActionKeys(body, ["email", "access", "refresh"]);
    const {access, refresh} = body;
    if (typeof access !== "string" || access.length > 12000 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(access)
      || typeof refresh !== "string" || refresh.length < 5 || refresh.length > 2048 || /\s/.test(refresh))
      return failureMessage("Request a fresh sign-in link.", 400);
    return await complete(request, url, access, () => verifyHostedEmailSession(access, refresh, email, nonce));
  } catch (error) {
    if (error instanceof ClientRequestError) return failureMessage(error.message, error.status);
    return failureMessage("Secure sign-in is temporarily unavailable.", 503);
  }
}

function destinationResponse(request: Request, destination: URL) {
  return request.method === "POST" ? NextResponse.json({destination: destination.pathname + destination.search}, {
    headers: {"Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer"},
  }) : NextResponse.redirect(destination);
}

function failureMessage(message: string, status: number) {
  return NextResponse.json({message}, {status, headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}

async function complete(request:Request, url:URL, proofKey:string, verify:()=>ReturnType<typeof verifyEmployerMagicLink>) {
  try {
    const rateLimit = await checkCallbackAttemptLimit(request, proofKey);
    if (!rateLimit.allowed) return failed(url, request, "rate-limited");
    const result = await verify();
    if (result.platformVerificationRequired) {
      const response = destinationResponse(request, new URL(platformVerifyPath, url.origin));
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("Referrer-Policy", "no-referrer");
      setLevyTateAuthCookies(response, request.headers.get("host"), [
        {name: levytateBetaSessionCookie, value: "", maxAge: 0},
        {name: levytateSupabaseAccessCookie, value: "", maxAge: 0},
        {name: levytateSupabaseRefreshCookie, value: "", maxAge: 0},
        {name: platformChallengeCookie, value: result.access_token, maxAge: 600},
      ]);
      return response;
    }
    const role = normaliseMvpUserRole(result.membership.role);
    const first = getCoreEarlyAccessPolicy(role).modules.find((module) => module.availability === "enabled")?.moduleKey;
    const homePath = levyTateAppHomePath(requestHostname(request.headers.get("host") || url.host));
    const destination = new URL(homePath, url.origin);
    if (first) destination.searchParams.set("module", first);
    const session = await readLevyTateBetaSession(result.sessionToken);
    if (!session) return failed(url, request, "invalid-link");
    const termsGate = await getTermsGateState(session);
    if (!termsGate.bypass && !termsGate.accepted) destination.pathname = termsGate.authorisedAcceptor ? "/levytate/accept-terms" : homePath;
    const response = destinationResponse(request, destination);
    setLevyTateAuthCookies(response, request.headers.get("host"), [
      { name: levytateBetaSessionCookie, value: result.sessionToken, maxAge: levytateBetaSessionMaxAge },
      { name: levytateSupabaseAccessCookie, value: result.access_token, maxAge: Math.min(result.expires_in ?? 3600, levytateAuthCookieMaxAge) },
      { name: levytateSupabaseRefreshCookie, value: result.refresh_token, maxAge: levytateAuthCookieMaxAge },
    ]);
    return response;
  } catch (error) {
    if (error instanceof LevyTateAuthError && error.code !== "configuration") {
      if (error.code === "invalid_link") {
        try { if (!(await recordInvalidCallback(request)).allowed) return failed(url, request, "rate-limited"); }
        catch { return failed(url, request, "unavailable"); }
      }
      return failed(url, request, "invalid-link");
    }
    return failed(url, request, error instanceof AuthenticationDependencyError && error.status === 429 ? "rate-limited" : "unavailable");
  }
}
function failed(url: URL, request: Request, reason: string) {
  if (request.method === "POST") {
    if (reason === "rate-limited") return failureMessage("Too many attempts. Wait a few minutes before trying again.", 429);
    if (reason === "unavailable") return failureMessage("Secure sign-in is temporarily unavailable. Please try again.", 503);
    return failureMessage("Check the invited address or request a fresh sign-in link.", 401);
  }
  const path = levyTateEmployerSignInPath(requestHostname(request.headers.get("host") || url.host));
  const response = NextResponse.redirect(new URL(`${path}?auth=${reason}`, url.origin));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}
