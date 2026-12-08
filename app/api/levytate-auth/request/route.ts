import { NextResponse } from "next/server";
import { genericSignInRequestMessage, requestEmployerSignIn } from "@/lib/server/levytate-auth";
import { checkMagicLinkRequestLimits, LevyTateRateLimitStoreError } from "@/lib/server/levytate-auth-rate-limit";
import { ClientRequestError, emailCallbackForRequest, readBrowserJson, requireActionKeys } from "@/lib/server/levytate-request-boundary";
import { AuthenticationDependencyError } from "@/lib/server/levytate-auth-provider-request";

const waitMessage = "Please wait before requesting another sign-in link.";
const unavailableMessage = "Secure sign-in is temporarily unavailable. Please try again shortly.";

export async function POST(request: Request) {
  const generic = NextResponse.json({ ok: true, message: genericSignInRequestMessage });
  try {
    const body = await readBrowserJson(request, 4096);
    requireActionKeys(body, ["email"]);
    if (typeof body.email !== "string" || !body.email.trim()) return generic;
    const callback = emailCallbackForRequest(request, "/levytate/auth/callback");
    const rateLimit = await checkMagicLinkRequestLimits(request, body.email);
    if (!rateLimit.allowed) return NextResponse.json({ ok: false, message: waitMessage }, { status: 429 });
    await requestEmployerSignIn(body.email, callback);
  } catch (error) {
    if (error instanceof ClientRequestError) return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    if (error instanceof AuthenticationDependencyError) return NextResponse.json({ ok: false, message: error.message }, { status: error.status });
    if (error instanceof LevyTateRateLimitStoreError) {
      return NextResponse.json({ ok: false, message: unavailableMessage }, { status: 503 });
    }
    console.error("LevyTate secure sign-in request failed", { outcome: "dependency_unavailable" });
    return NextResponse.json({ ok: false, message: unavailableMessage }, { status: 503 });
  }
  return generic;
}
