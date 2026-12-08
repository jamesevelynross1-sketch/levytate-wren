import { afterEach, describe, expect, it, vi } from "vitest";
import { getLevyTateSupabaseConfig } from "@/lib/server/levytate-supabase";
import { serviceKeyHeaders } from "@/lib/server/levytate-service-key-headers";
import { emailCallbackForRequest } from "@/lib/server/levytate-request-boundary";
import { isLevyTateAuthCookieHost, levyTateAuthCallbackUrl, levyTateEmployerSignInUrl, levyTateProviderSignInUrl } from "@/lib/levytate/hosts";
import { isProviderDeliveryEnvironmentEnabled } from "@/lib/server/levytate-provider-delivery";
import { providerCollaborationEnabled } from "@/lib/server/levytate-provider-collaboration";

afterEach(() => vi.unstubAllEnvs());

describe("Pilot 001 production boundaries", () => {
  it("requires both dedicated production settings and keeps preview on its own database", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://preview.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "preview-fixture");
    vi.stubEnv("LEVYTATE_SUPABASE_URL", "https://production.test");
    vi.stubEnv("LEVYTATE_SUPABASE_SECRET_KEY", "");
    expect(getLevyTateSupabaseConfig()).toBeNull();
    vi.stubEnv("LEVYTATE_SUPABASE_SECRET_KEY", "sb_secret_fixture");
    expect(getLevyTateSupabaseConfig()).toEqual({ url: "https://production.test", serviceRoleKey: "sb_secret_fixture" });
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getLevyTateSupabaseConfig()).toEqual({ url: "https://preview.test", serviceRoleKey: "preview-fixture" });
    expect(serviceKeyHeaders("sb_secret_fixture")).toEqual({ apikey: "sb_secret_fixture" });
    expect(serviceKeyHeaders("legacy")).toEqual({ apikey: "legacy", Authorization: "Bearer legacy" });
  });

  it("keeps protected checks isolated and issues production email only on the customer domain", () => {
    const sha = "a".repeat(40);
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LEVYTATE_APP_BASE_URL", "https://app.levytate.co.uk");
    vi.stubEnv("VERCEL_URL", "pilot-candidate.vercel.app");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", sha);
    vi.stubEnv("LEVYTATE_PILOT_ACCEPTANCE_SHA", sha);
    const path = "/levytate/auth/callback";
    expect(isLevyTateAuthCookieHost("pilot-candidate.vercel.app")).toBe(true);
    const internal = new Request("https://pilot-candidate.vercel.app/login");
    const publicRequest = new Request("https://app.levytate.co.uk/login");
    vi.stubEnv("LEVYTATE_APP_BASE_URL", "https://pilot-candidate.vercel.app");
    for (const callbackPath of [path, "/levytate/provider/auth/callback"] as const) {
      expect(levyTateAuthCallbackUrl(internal.url, callbackPath)).toBe("https://app.levytate.co.uk" + callbackPath);
      expect(() => emailCallbackForRequest(internal, callbackPath)).toThrow("Open app.levytate.co.uk");
      expect(emailCallbackForRequest(publicRequest, callbackPath)).toBe("https://app.levytate.co.uk" + callbackPath);
    }
    expect(levyTateEmployerSignInUrl()).toBe("https://app.levytate.co.uk/login");
    expect(levyTateProviderSignInUrl()).toBe("https://app.levytate.co.uk/levytate/provider/login");
    expect(isLevyTateAuthCookieHost("other.vercel.app")).toBe(false);
    expect(levyTateAuthCallbackUrl("https://app.levytate.co.uk/login", path)).toBe("https://app.levytate.co.uk" + path);
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "b".repeat(40));
    expect(isLevyTateAuthCookieHost("pilot-candidate.vercel.app")).toBe(false);
    expect(levyTateAuthCallbackUrl("https://pilot-candidate.vercel.app/login", path)).toBe("https://app.levytate.co.uk" + path);
  });

  it("requires separate provider switches and a specific pilot employer", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LEVYTATE_PROVIDER_DELIVERY_ENABLED", "true");
    vi.stubEnv("LEVYTATE_PROVIDER_COLLABORATION_ENABLED", "true");
    vi.stubEnv("LEVYTATE_PROVIDER_PILOT_ORGANISATION_ID", "*");
    expect(isProviderDeliveryEnvironmentEnabled()).toBe(false);
    expect(providerCollaborationEnabled()).toBe(false);
    vi.stubEnv("LEVYTATE_PROVIDER_PILOT_ORGANISATION_ID", "84261783-62de-4cd8-9212-89ae57cd7325");
    expect(providerCollaborationEnabled()).toBe(true);
    vi.stubEnv("LEVYTATE_PROVIDER_DELIVERY_ENABLED", "false");
    expect(providerCollaborationEnabled()).toBe(false);
  });
});
