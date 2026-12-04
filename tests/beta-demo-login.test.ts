import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authority = vi.hoisted(() => ({ canonical: vi.fn(), legacy: vi.fn(), prospect: vi.fn(), firstLogin: vi.fn(), select: vi.fn(), insert: vi.fn() }));
vi.mock("@/lib/server/levytate-early-access", () => ({ getEarlyAccessRequestByEmail: authority.canonical }));
vi.mock("@/lib/server/levytate-beta-access-grants", () => ({ getPersistentEarlyAccessState: authority.legacy }));
vi.mock("@/lib/server/levytate-prospect-access", async (original) => ({
  ...await original<typeof import("@/lib/server/levytate-prospect-access")>(),
  assertProspectLoginAccess: authority.prospect,
  recordProspectFirstLogin: authority.firstLogin,
}));
vi.mock("@/lib/server/levytate-auth-rate-limit", async (original) => ({
  ...await original<typeof import("@/lib/server/levytate-auth-rate-limit")>(),
  checkBetaLoginLimits: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("@/lib/server/levytate-supabase", async (original) => ({
  ...await original<typeof import("@/lib/server/levytate-supabase")>(),
  getLevyTateSupabaseConfig: () => ({ url: "https://njyxfjkzbprowhnuwcud.supabase.co", serviceRoleKey: "fictional-test-only" }),
  supabaseSelect: authority.select,
  supabaseInsert: authority.insert,
}));

import { POST } from "@/app/api/levytate-beta-login/route";

beforeEach(() => {
  vi.stubEnv("LEVYTATE_BETA_LOGIN_ENABLED", "true");
  vi.stubEnv("LEVYTATE_BETA_CODE", "fictional-demo-code-for-unit-test");
  vi.stubEnv("LEVYTATE_BETA_SESSION_SECRET", "fictional-test-session-secret-never-a-credential");
  vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED", "false");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("LEVYTATE_APP_BASE_URL", "https://app.levytate.co.uk");
  authority.canonical.mockReset().mockResolvedValue({ status: "Approved", email: "admin.demo@levytate.test" });
  authority.legacy.mockReset().mockRejectedValue(new Error("Optional legacy table absent"));
  authority.prospect.mockReset().mockResolvedValue(null);
  authority.firstLogin.mockReset().mockResolvedValue(null);
  authority.select.mockReset();
  authority.insert.mockReset().mockResolvedValue([]);
});

describe("dedicated staging demonstration sign-in boundary", () => {
  const organisationId = "3fde3629-5fc0-4588-81f4-d2858cd9a24c";
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "codex/levytate-free-staging-20261124");
    vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED", "true");
    vi.stubEnv("LEVYTATE_DEMO_ORGANISATION_ID", organisationId);
    vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_SECRET", "fictional-controller-test-secret-never-a-credential");
    authority.select.mockImplementation(async (_config, table: string, query: URLSearchParams) => {
      if (table === "levytate_organisations") return [{ id: organisationId, workspace_template: "levytate-sales-demo-v1", status: "Active" }];
      if (table === "levytate_employees" && query.get("organisation_id") === `eq.${organisationId}` && query.get("status") === "eq.Active") {
        return [{ email: "manager.demo@levytate.test" }, { email: "employee.demo@levytate.test" }];
      }
      if (table === "levytate_users") return [
        { id: "admin", organisation_id: organisationId, email: "admin.demo@levytate.test", role: "Employer Admin", active: true },
        { id: "manager", organisation_id: organisationId, email: "manager.demo@levytate.test", role: "Line Manager", active: true },
        { id: "employee", organisation_id: organisationId, email: "employee.demo@levytate.test", role: "Employee", active: true },
      ].filter((row) => query.get("email") === `eq.${row.email}`);
      throw new Error("Unexpected demo fixture table");
    });
  });

  it.each(["manager.demo@levytate.test", "employee.demo@levytate.test"])("explains the missing People record on direct sign-in for %s", async (email) => {
    const original = authority.select.getMockImplementation()!;
    authority.select.mockImplementation((config, table, query) => table === "levytate_employees" ? [] : original(config, table, query));
    const response = await POST(request(email));
    expect(response.status).toBe(409);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect((await response.json()).message).toContain(email);
  });

  it.each(["admin.demo@levytate.test", "manager.demo@levytate.test", "employee.demo@levytate.test"])("issues both cookies after validating prepared %s", async (email) => {
    const response = await POST(request(email));
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("levytate_beta_session=");
    expect(response.headers.get("set-cookie")).toContain("levytate_demo_controller=");
    expect(authority.legacy).not.toHaveBeenCalled();
  });

  it.each(["hello@levytate.co.uk", "another-approved@levytate.test"])("never grants the demonstration code access to %s", async (email) => {
    const response = await POST(request(email));
    expect(response.status).toBe(403);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(authority.canonical).not.toHaveBeenCalled();
  });

  it("does not issue a session if the prepared organisation is not a demonstration tenant", async () => {
    const original = authority.select.getMockImplementation()!;
    authority.select.mockImplementation(async (config, table: string, query: URLSearchParams) => table === "levytate_organisations"
      ? [{ id: organisationId, workspace_template: "levytate-client-v1", status: "Active" }]
      : original(config, table, query));
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(authority.canonical).not.toHaveBeenCalled();
  });

  it.each(["disabled", "missing-secret"])("does not fall through to wider beta access when the controller is %s", async (failure) => {
    if (failure === "disabled") vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED", "false");
    else vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_SECRET", "");
    const response = await POST(request());
    expect(response.status).toBe(failure === "disabled" ? 404 : 503);
    expect(response.headers.has("set-cookie")).toBe(false);
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

function request(email = "admin.demo@levytate.test", code = "fictional-demo-code-for-unit-test") {
  return new Request("https://app.levytate.co.uk/api/levytate-beta-login", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://app.levytate.co.uk", host: "app.levytate.co.uk" },
    body: JSON.stringify({ email, code }),
  });
}

describe("prepared demo account sign-in", () => {
  it("accepts a canonical approved identity without requiring a legacy subscribers table", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("levytate_beta_session=");
    expect(authority.legacy).not.toHaveBeenCalled();
    expect(authority.prospect).toHaveBeenCalledExactlyOnceWith("admin.demo@levytate.test");
  });

  it.each([
    ["admin.demo@levytate.test", "incorrect-code", 401],
    ["person@example.com", "fictional-demo-code-for-unit-test", 403],
  ])("retains the code and fictional-identity gates for %s", async (email, code, status) => {
    const response = await POST(request(email, code));
    expect(response.status).toBe(status);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(authority.canonical).not.toHaveBeenCalled();
  });

  it("retains a legacy approval where no canonical approval exists", async () => {
    authority.canonical.mockResolvedValue(null);
    authority.legacy.mockResolvedValue("approved");
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(authority.legacy).toHaveBeenCalledExactlyOnceWith("admin.demo@levytate.test");
  });

  it.each(["Pending", "Declined"])("does not grant access to an unapproved %s identity", async (status) => {
    authority.canonical.mockResolvedValue({ status });
    authority.legacy.mockResolvedValue("none");
    const response = await POST(request());
    expect(response.status).toBe(403);
    expect(response.headers.has("set-cookie")).toBe(false);
  });

  it("fails closed if no canonical approval exists and the legacy authority is unavailable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    authority.canonical.mockResolvedValue(null);
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(authority.firstLogin).not.toHaveBeenCalled();
  });
});
