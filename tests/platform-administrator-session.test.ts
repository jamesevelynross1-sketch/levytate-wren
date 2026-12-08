import { afterEach, describe, expect, it, vi } from "vitest";
import { createLevyTateBetaSession, readLevyTateBetaSession } from "@/lib/levytate/config/beta-access";

afterEach(() => vi.unstubAllEnvs());

describe("production platform administrator sessions", () => {
  const email = "operator@example.test";
  const subject = "a273314b-02fd-4a0e-8962-db33b4bdb54f";
  const sessionId = "80af5182-8c1c-44f9-af35-e47f1ccfb830";
  it("rejects a pre-upgrade administrator cookie and shared-code login in production", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const oldSession = await createLevyTateBetaSession(email, "beta_admin", {authMode: "supabase_email", authSubject: subject});
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await readLevyTateBetaSession(oldSession)).toBeNull();
    await expect(createLevyTateBetaSession("hello@levytate.co.uk", "beta_admin")).rejects.toThrow();
  });
  it("requires a verified second factor and a revocable provider session", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    await expect(createLevyTateBetaSession(email, "beta_admin", {authMode: "supabase_email", authSubject: subject})).rejects.toThrow();
    await expect(createLevyTateBetaSession(email, "beta_admin", {authMode: "supabase_email", authSubject: subject, platformAal2: true})).rejects.toThrow();
    const token = await createLevyTateBetaSession(email, "beta_admin", {authMode: "supabase_email", authSubject: subject, platformAal2: true, platformSessionId: sessionId});
    expect(await readLevyTateBetaSession(token)).toMatchObject({email, accessLevel: "beta_admin", platformSessionId: sessionId});
  });
  it("keeps ordinary employer sessions separate", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    const token = await createLevyTateBetaSession("employee@example.test", "beta_user", {authMode: "supabase_email", authSubject: subject});
    const parsed = await readLevyTateBetaSession(token);
    expect(parsed?.accessLevel).toBe("beta_user");
    expect(parsed?.platformAal2).toBeUndefined();
  });
});
