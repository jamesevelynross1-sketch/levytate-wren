import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/levytate-supabase", () => ({
  getLevyTateSupabaseConfig: () => ({
    url: "https://fictional-auth.supabase.co",
    serviceRoleKey: "unit-test-only",
  }),
}));

import { ensurePendingProviderAuthIdentity } from "@/lib/server/levytate-provider-first-sign-in";
import { readFileSync } from "node:fs";

const email = "fictional-provider@sample.test";
afterEach(() => vi.unstubAllGlobals());

describe("provider first sign-in with public signup disabled", () => {
  it("prepares a known pending account with the server-only Auth Admin API", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ users: [] }))
      .mockResolvedValueOnce(Response.json({ id: "user-1", email }, { status: 201 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(ensurePendingProviderAuthIdentity(email)).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][0]).toContain("/auth/v1/admin/users?");
    expect(fetcher.mock.calls[1][0]).toBe("https://fictional-auth.supabase.co/auth/v1/admin/users");
    const init = fetcher.mock.calls[1][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      email, email_confirm: true, user_metadata: { levytate_provider_access: true },
    });
  });

  it("reuses an existing identity and never duplicates its Auth user", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ users: [{ id: "existing", email }] }));
    vi.stubGlobal("fetch", fetcher);
    await expect(ensurePendingProviderAuthIdentity(email)).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("fails closed if the Admin API cannot confirm the identity", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ users: [] }))
      .mockResolvedValueOnce(Response.json({ error: "unavailable" }, { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(ensurePendingProviderAuthIdentity(email)).rejects.toThrow("temporarily unavailable");
  });

  it("keeps OTP sign-in invitation-only and avoids the disabled signup endpoint", () => {
    const auth = readFileSync(new URL("../lib/server/levytate-provider-auth.ts", import.meta.url), "utf8");
    expect(auth).toContain("await hasProviderWorkspaceAccess(memberships[0])");
    expect(auth).toContain("ensurePendingProviderAuthIdentity(email)");
    expect(auth).toContain("create_user: false");
    expect(auth).not.toContain("create_user: true");
    expect(auth).toContain('if (!tokenHash || !["email", "magiclink"].includes(type))');
  });
});
