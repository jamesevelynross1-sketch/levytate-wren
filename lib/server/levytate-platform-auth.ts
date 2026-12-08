import "server-only";
import QRCode from "qrcode";
import { createLevyTateBetaSession, normaliseBetaEmail } from "@/lib/levytate/config/beta-access";
import { findAuthIdentityByEmail } from "@/lib/server/levytate-auth-directory";
import { getLevyTateSupabaseConfig, supabaseFetchJson, supabaseSelect } from "@/lib/server/levytate-supabase";
import { serviceKeyHeaders } from "@/lib/server/levytate-service-key-headers";

export const platformChallengeCookie = "levytate_platform_verification";
export const platformVerifyPath = "/levytate/platform/verify";

type Factor = { id: string; factor_type: string; status: string };
type AuthUser = { id: string; email?: string; factors?: Factor[] };
type PlatformMember = { id: string; organisation_id: string; email: string; role: string; access_level: string; active: boolean; auth_subject: string; auth_binding_status: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function platformMfaRequired() {
  return process.env.VERCEL_ENV === "production" || process.env.LEVYTATE_PLATFORM_MFA_REQUIRED === "true";
}

export class PlatformVerificationError extends Error {
  constructor(message: string, readonly status: number, readonly reference?: string) { super(message); }
}
function config() {
  const value = getLevyTateSupabaseConfig();
  if (!value) throw new PlatformVerificationError("Verification is temporarily unavailable.", 503);
  return value;
}

export async function requestDesignatedAdminEmail(email: string, redirectTo: string, request: (path: string, init?: RequestInit) => Promise<Response>) {
  const identity = await findAuthIdentityByEmail(email, request);
  const confirmed = Boolean(identity?.email_confirmed_at);
  return request(`${confirmed ? "otp" : "invite"}?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST", body: JSON.stringify({ email, ...(confirmed ? { create_user: false } : {}) }),
  });
}

async function userAuth<T>(path: string, access: string, body?: object): Promise<T> {
  if (!access) throw new PlatformVerificationError("Sign in again to continue.", 401);
  const db = config();
  const step = path === "user" ? "identity" : path === "factors" ? "enrolment" : "challenge";
  const response = await fetch(`${db.url}/auth/v1/${path}`, {
    method: body ? "POST" : "GET", headers: { ...serviceKeyHeaders(db.serviceRoleKey), Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}), redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
  }).catch(() => { throw new PlatformVerificationError("Verification is temporarily unavailable.", 503, step + "-connection"); });
  if (!response.ok) {
    const failure = await response.json().catch(() => ({})) as { error_code?: string };
    if (failure.error_code === "mfa_totp_enroll_not_enabled" || failure.error_code === "mfa_totp_verify_not_enabled"
      || failure.error_code === "mfa_totp_enroll_disabled" || failure.error_code === "mfa_totp_verify_disabled") {
      throw new PlatformVerificationError("Authenticator verification is disabled in the identity provider. Contact the platform owner.", 503);
    }
    if (response.status === 429) throw new PlatformVerificationError("Too many attempts. Try again later.", 429);
    if (response.status >= 500) throw new PlatformVerificationError("Verification is temporarily unavailable.", 503, step + "-provider");
    throw new PlatformVerificationError("Verification failed. Check your code or sign in again.", 403, step + "-rejected");
  }
  return response.json() as Promise<T>;
}

async function currentPlatformIdentity(access: string) {
  const user = await userAuth<AuthUser>("user", access);
  const email = normaliseBetaEmail(user.email ?? "");
  const database = config();
  const members = await supabaseSelect<{organisation_id:string; auth_subject:string|null; auth_binding_status:string}>(database, "levytate_users", new URLSearchParams({
    select: "organisation_id,auth_subject,auth_binding_status", email: `eq.${email}`,
    role: "eq.Platform Admin", active: "eq.true", access_level: "eq.beta_admin", limit: "2",
  }));
  const [m] = members;
  if (!email || !uuid.test(user.id) || members.length !== 1
    || !((m.auth_binding_status === "pending" && !m.auth_subject) || (m.auth_binding_status === "bound" && m.auth_subject === user.id))) {
    throw new PlatformVerificationError("The platform designation is unavailable.", 403);
  }
  const organisations = await supabaseSelect<{id:string}>(database, "levytate_organisations", new URLSearchParams({
    select: "id", id: `eq.${m.organisation_id}`, slug: "eq.levytate-internal", status: "eq.Active",
    workspace_template: "neq.levytate-client-v1", limit: "1",
  }));
  if (organisations.length !== 1) throw new PlatformVerificationError("The platform designation is unavailable.", 403);
  return { user, bound: m.auth_binding_status === "bound" };
}

export async function beginPlatformVerification(access: string) {
  const { user, bound } = await currentPlatformIdentity(access);
  const enrolled = user.factors?.find(f => f.factor_type === "totp" && f.status === "verified");
  if (enrolled) return { factorId: enrolled.id, secret: null, qr: null };
  // Losing the enrolled device after initial binding requires operator recovery.
  if (bound) throw new PlatformVerificationError("Contact the platform owner to recover your authenticator.", 403);
  const created = await userAuth<{id: string; totp: {secret: string}}>("factors", access, {
    factor_type: "totp", issuer: "LevyTate", friendly_name: `LevyTate ${crypto.randomUUID().slice(0,8)}`,
  });
  const secret = created.totp?.secret;
  if (!user.email || typeof secret !== "string" || !/^[A-Z2-7]{16,128}$/.test(secret)) {
    throw new PlatformVerificationError("A fresh authenticator setup could not be prepared. Sign in again.", 503);
  }
  // Generate the QR locally from the same newly enrolled factor that GoTrue will verify.
  const parameters = new URLSearchParams({secret, issuer: "LevyTate", algorithm: "SHA1", digits: "6", period: "30"});
  const uri = `otpauth://totp/LevyTate:${encodeURIComponent(user.email)}?${parameters}`;
  const qr = await QRCode.toDataURL(uri, {type: "image/png", errorCorrectionLevel: "M", margin: 4, scale: 8});
  return {factorId: created.id, secret, qr};
}

export async function verifyPlatformCode(access: string, factorId: string, code: string) {
  if (!uuid.test(factorId) || !/^\d{6}$/.test(code)) throw new PlatformVerificationError("Enter the six-digit authenticator code.", 400);
  const { user, bound } = await currentPlatformIdentity(access);
  const factors = user.factors ?? [];
  const factor = factors.find(f => f.id === factorId && f.factor_type === "totp");
  // GoTrue can omit unverified factors from its user representation. Its challenge
  // endpoint checks ownership with the user token on every request.
  if ((bound || factors.some(f => f.status === "verified")) && factor?.status !== "verified")
    throw new PlatformVerificationError("Choose the enrolled authenticator.", 403);
  const challenge = await userAuth<{id:string}>(`factors/${factorId}/challenge`, access, {});
  const session = await userAuth<{access_token:string;refresh_token:string;expires_in:number}>(`factors/${factorId}/verify`,access,{challenge_id:challenge.id,code});
  return { ...session, ...await platformSessionFromVerifiedToken(session.access_token, user.id) };
}

export async function platformSessionFromVerifiedToken(access: string, expectedSubject: string) {
  const membership = await supabaseFetchJson<PlatformMember>(config(),"rpc/levytate_verify_platform_administrator",{
    method:"POST", headers:{Authorization:`Bearer ${access}`}, body:"{}", cache:"no-store",
  });
  if (membership.auth_subject !== expectedSubject || membership.role !== "Platform Admin" || !membership.active || membership.auth_binding_status !== "bound")
    throw new PlatformVerificationError("The platform designation is unavailable.", 403);
  // The RPC above has verified this exact JWT with the identity provider.
  const claims = JSON.parse(Buffer.from(access.split(".")[1], "base64url").toString());
  if (typeof claims.session_id !== "string" || !uuid.test(claims.session_id) || !await platformSessionIsActive(expectedSubject, claims.session_id))
    throw new PlatformVerificationError("The verified session has ended. Sign in again.", 401);
  const sessionToken = await createLevyTateBetaSession(membership.email, "beta_admin", {
    authMode: "supabase_email", authSubject: expectedSubject, platformAal2: true, platformSessionId: claims.session_id,
  });
  return {membership,sessionToken};
}

export async function platformSessionIsActive(subject: string, sessionId: string) {
  if (!uuid.test(subject) || !uuid.test(sessionId)) return false;
  return await supabaseFetchJson<boolean>(config(), "rpc/levytate_platform_session_active", {
    method: "POST", body: JSON.stringify({ p_subject: subject, p_session: sessionId }), cache: "no-store",
  }) === true;
}
