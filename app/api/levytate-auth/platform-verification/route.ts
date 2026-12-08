import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { levytateBetaSessionCookie, levytateBetaSessionMaxAge } from "@/lib/levytate/config/beta-access";
import { levytateSupabaseAccessCookie, levytateSupabaseRefreshCookie } from "@/lib/server/levytate-auth";
import { setLevyTateAuthCookies } from "@/lib/server/levytate-auth-cookies";
import { LevyTateSupabaseError } from "@/lib/server/levytate-supabase";
import { checkPlatformVerificationLimit, LevyTateRateLimitStoreError } from "@/lib/server/levytate-auth-rate-limit";
import { ClientRequestError, readBrowserJson, requireActionKeys } from "@/lib/server/levytate-request-boundary";
import { beginPlatformVerification, platformChallengeCookie, PlatformVerificationError, platformMfaRequired, verifyPlatformCode } from "@/lib/server/levytate-platform-auth";

function reply(body: object, status = 200) {
  return NextResponse.json(body, {status, headers: {"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
export async function POST(request: Request) {
  try {
    if (!platformMfaRequired()) return reply({message:"Unavailable."},404);
    const body = await readBrowserJson(request, 1024);
    const store = await cookies();
    const token = store.get(platformChallengeCookie)?.value;
    if (!token) return reply({message:"Sign in again to start verification."},401);
    if (!(await checkPlatformVerificationLimit(request,token)).allowed) return reply({message:"Too many attempts. Try again later."},429);
    if (body.action === "begin") {
      requireActionKeys(body,["action"]);
      return reply(await beginPlatformVerification(token));
    }
    requireActionKeys(body,["action","factorId","code"]);
    if (body.action !== "verify" || typeof body.factorId !== "string" || typeof body.code !== "string") return reply({message:"Check your code."},400);
    const accepted = await verifyPlatformCode(token,body.factorId,body.code);
    const response = reply({ok:true});
    setLevyTateAuthCookies(response, request.headers.get("host"), [
      {name:levytateBetaSessionCookie,value:accepted.sessionToken,maxAge:levytateBetaSessionMaxAge},
      {name:levytateSupabaseAccessCookie,value:accepted.access_token,maxAge:Math.min(accepted.expires_in,levytateBetaSessionMaxAge)},
      {name:levytateSupabaseRefreshCookie,value:accepted.refresh_token,maxAge:levytateBetaSessionMaxAge},
      {name:platformChallengeCookie,value:"",maxAge:0},
    ]);
    return response;
  } catch (error) {
    if (error instanceof PlatformVerificationError) return reply({message:error.message, reference:error.reference},error.status);
    if (error instanceof ClientRequestError) return reply({message:error.message},error.status);
    const reference = error instanceof LevyTateRateLimitStoreError ? "security-controls"
      : error instanceof LevyTateSupabaseError ? "directory" : "verification";
    return reply({message:"Administrator verification is temporarily unavailable. Sign in again if the problem persists.", reference},503);
  }
}
