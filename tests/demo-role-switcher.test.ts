import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  config: { url: "https://njyxfjkzbprowhnuwcud.supabase.co", serviceRoleKey: "fictional-test-only" },
  memberships: [] as Array<{ id: string; organisation_id: string; email: string; role: string; active: boolean }>,
  organisations: [] as Array<{ id: string; workspace_template: string; status: string }>,
  people: [] as Array<{ organisation_id: string; email: string; status: string }>,
  select: vi.fn(),
  insert: vi.fn(),
  session: vi.fn(),
}));
vi.mock("@/lib/server/levytate-supabase", () => ({
  getLevyTateSupabaseConfig: () => fixture.config,
  supabaseSelect: fixture.select,
  supabaseInsert: fixture.insert,
}));
vi.mock("@/lib/levytate/config/beta-access", async (original) => ({
  ...await original<typeof import("@/lib/levytate/config/beta-access")>(),
  createLevyTateBetaSession: fixture.session,
}));

import type { LevyTateBetaSession } from "@/lib/levytate/config/beta-access";
import { salesDemoPerspectiveOptions } from "@/lib/levytate/demo-role-switcher";
import {
  createDemoControllerAuthorisation,
  assertSalesDemoLoginAccess,
  getDemoRoleSwitcherState,
  isDemoRoleSwitcherRuntimeEnabled,
  switchDemoPerspective,
} from "@/lib/server/levytate-demo-role-switcher";
import { DemoModeIndicator, DemoPerspectiveMenu } from "@/components/levytate-mvp/DemoPerspectiveSwitcher";

const organisationId = "3fde3629-5fc0-4588-81f4-d2858cd9a24c";
const differentOrganisation = "67c054ba-e47a-4c8a-9fd1-428b6f68aa46";
const adminEmail = "admin.demo@levytate.test";
const managerEmail = "manager.demo@levytate.test";
const employeeEmail = "employee.demo@levytate.test";

function session(email = adminEmail): LevyTateBetaSession {
  return { email, accessLevel: "beta_user", authMode: "internal_beta", issuedAt: Date.now(), expiresAt: Date.now() + 8 * 60 * 60 * 1000 };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-28T12:00:00.000Z"));
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "codex/levytate-free-staging-20261124");
  vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED", "true");
  vi.stubEnv("LEVYTATE_DEMO_ORGANISATION_ID", organisationId);
  vi.stubEnv("LEVYTATE_DEMO_CONTROLLER_EMAIL", adminEmail);
  vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_SECRET", "fictional-controller-test-secret-never-a-credential");
  vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_LOCAL_ENABLED", "false");
  fixture.config = { url: "https://njyxfjkzbprowhnuwcud.supabase.co", serviceRoleKey: "fictional-test-only" };
  fixture.memberships = [
    { id: "admin", organisation_id: organisationId, email: adminEmail, role: "Employer Admin", active: true },
    { id: "manager", organisation_id: organisationId, email: managerEmail, role: "Line Manager", active: true },
    { id: "employee", organisation_id: organisationId, email: employeeEmail, role: "Employee", active: true },
  ];
  fixture.organisations = [{ id: organisationId, workspace_template: "levytate-sales-demo-v1", status: "Active" }];
  fixture.people = [managerEmail, employeeEmail].map((email) => ({ organisation_id: organisationId, email, status: "Active" }));
  fixture.select.mockReset().mockImplementation(async (_config, table: string, query: URLSearchParams) => {
    if (table === "levytate_users") return fixture.memberships.filter((row) => query.get("email") === `eq.${row.email}`);
    if (table === "levytate_organisations") return fixture.organisations.filter((row) => query.get("id") === `eq.${row.id}`);
    if (table === "levytate_employees") {
      expect(query.get("select")).toBe("email");
      expect(query.get("or")).toBe(`(email.ilike.${managerEmail},email.ilike.${employeeEmail})`);
      return fixture.people.filter((person) => query.get("organisation_id") === `eq.${person.organisation_id}` && query.get("status") === `eq.${person.status}`);
    }
    throw new Error(`Unexpected fixture table ${table}`);
  });
  fixture.insert.mockReset().mockResolvedValue([]);
  fixture.session.mockReset().mockResolvedValue("fictional-signed-session");
});

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("scoped hosted sales demonstration", () => {
  it("enables only the authorised Preview branch and pinned project and organisation", () => {
    expect(isDemoRoleSwitcherRuntimeEnabled()).toBe(true);
    fixture.config.url = "https://another-project.supabase.co";
    expect(isDemoRoleSwitcherRuntimeEnabled()).toBe(false);
    fixture.config.url = "https://njyxfjkzbprowhnuwcud.supabase.co";
    vi.stubEnv("LEVYTATE_DEMO_ORGANISATION_ID", "");
    expect(isDemoRoleSwitcherRuntimeEnabled()).toBe(false);
  });

  it.each([
    ["LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED", "false"],
    ["VERCEL_ENV", "production"],
    ["VERCEL_ENV", "development"],
    ["VERCEL_GIT_COMMIT_REF", "main"],
    ["LEVYTATE_DEMO_ORGANISATION_ID", "untrusted-org"],
  ])("fails closed for %s=%s without reading membership data", async (name, value) => {
    vi.stubEnv(name, value);
    expect(isDemoRoleSwitcherRuntimeEnabled()).toBe(false);
    await expect(createDemoControllerAuthorisation(session())).rejects.toMatchObject({ code: "disabled" });
    expect(fixture.select).not.toHaveBeenCalled();
  });

  it.each([adminEmail, managerEmail, employeeEmail])("issues a controller to the exact prepared %s identity", async (email) => {
    const actor = session(email);
    const token = await createDemoControllerAuthorisation(actor);
    const state = await getDemoRoleSwitcherState(actor, token);
    expect(state.options.map((option) => option.role)).toEqual(["Employer Admin", "Line Manager", "Employee"]);
    expect(state.currentRole).toBe(fixture.memberships.find((row) => row.email === email)?.role);
    expect(state.expiresAt).toBe(Date.now() + 30 * 60 * 1000);
    expect(fixture.insert).toHaveBeenCalledWith(expect.anything(), "levytate_audit_events", [expect.objectContaining({ actor_email: email, organisation_id: organisationId, action: "demo.controller_authorised" })], expect.anything());
  });

  it.each(["unrelated.demo@levytate.test", "hello@levytate.co.uk", "apprenticeshiplead.demo@levytate.test"])("does not authorise %s", async (email) => {
    await expect(assertSalesDemoLoginAccess(email)).rejects.toMatchObject({ code: "unauthorised" });
    await expect(createDemoControllerAuthorisation(session(email))).rejects.toMatchObject({ code: "unauthorised" });
    expect(fixture.select).not.toHaveBeenCalled();
    expect(fixture.insert).not.toHaveBeenCalled();
  });

  it("keeps the staging sign-in restriction mandatory when the optional runtime flag is off", async () => {
    vi.stubEnv("LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED", "false");
    await expect(assertSalesDemoLoginAccess(adminEmail)).rejects.toMatchObject({ code: "disabled" });
    await expect(assertSalesDemoLoginAccess("hello@levytate.co.uk")).rejects.toMatchObject({ code: "disabled" });
    expect(fixture.select).not.toHaveBeenCalled();
  });

  it("rejects genuine email-authenticated and expired sessions even for a fixed demo email", async () => {
    await expect(createDemoControllerAuthorisation({ ...session(), authMode: "supabase_email", authSubject: "subject" })).rejects.toMatchObject({ code: "unauthorised" });
    await expect(createDemoControllerAuthorisation({ ...session(), expiresAt: Date.now() })).rejects.toMatchObject({ code: "unauthorised" });
    expect(fixture.insert).not.toHaveBeenCalled();
  });

  it.each(["wrong-org", "wrong-template", "inactive-org", "missing-org", "cross-org-member", "wrong-role", "unknown-role", "inactive-member", "duplicate-member"])("refuses %s before issuing any controller or persona session", async (scenario) => {
    if (scenario === "wrong-org") fixture.memberships.forEach((row) => { row.organisation_id = differentOrganisation; });
    if (scenario === "wrong-template") fixture.organisations[0].workspace_template = "levytate-client-v1";
    if (scenario === "inactive-org") fixture.organisations[0].status = "Suspended";
    if (scenario === "missing-org") fixture.organisations = [];
    if (scenario === "cross-org-member") fixture.memberships[1].organisation_id = differentOrganisation;
    if (scenario === "wrong-role") fixture.memberships[2].role = "Employer Admin";
    if (scenario === "unknown-role") fixture.memberships[2].role = "Unrecognised role";
    if (scenario === "inactive-member") fixture.memberships[2].active = false;
    if (scenario === "duplicate-member") fixture.memberships.push({ ...fixture.memberships[2], id: "duplicate" });
    await expect(createDemoControllerAuthorisation(session())).rejects.toMatchObject({ code: "unauthorised" });
    expect(fixture.insert).not.toHaveBeenCalled();
    expect(fixture.session).not.toHaveBeenCalled();
  });

  it("revalidates the tenant and canonical roles on every switch and preserves controller expiry", async () => {
    const actor = session();
    const token = await createDemoControllerAuthorisation(actor);
    const original = await getDemoRoleSwitcherState(actor, token);
    vi.advanceTimersByTime(5 * 60 * 1000);
    const result = await switchDemoPerspective(actor, token, "line_manager");
    expect(result.state.currentRole).toBe("Line Manager");
    expect(result.state.expiresAt).toBe(original.expiresAt);
    expect(fixture.session).toHaveBeenCalledExactlyOnceWith(managerEmail, "beta_user", { authMode: "internal_beta" });
    fixture.memberships[1].active = false;
    await expect(switchDemoPerspective(actor, token, "employee")).rejects.toMatchObject({ code: "unauthorised" });
    expect(fixture.session).toHaveBeenCalledTimes(1);
  });

  it("rejects arbitrary roles and the legacy Lead perspective in the staging demonstration", async () => {
    const actor = session();
    const token = await createDemoControllerAuthorisation(actor);
    await expect(switchDemoPerspective(actor, token, "Platform Admin")).rejects.toMatchObject({ code: "invalid_request" });
    await expect(switchDemoPerspective(actor, token, "apprenticeship_lead")).rejects.toMatchObject({ code: "invalid_request" });
    expect(fixture.session).not.toHaveBeenCalled();
  });

  it("keeps re-entry guidance readable after expiry without authorising another switch", async () => {
    const actor = session(employeeEmail);
    const token = await createDemoControllerAuthorisation(actor);
    vi.advanceTimersByTime(30 * 60 * 1000);
    await expect(switchDemoPerspective(actor, token, "employer_admin")).rejects.toMatchObject({ status: 401 });
    const state = await getDemoRoleSwitcherState(actor, undefined);
    expect(state).toMatchObject({ currentRole: "Employee", requiresReauthentication: true, expiresAt: 0 });
    expect(fixture.session).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(createElement(DemoPerspectiveMenu, { controller: { state, switchingTo: null, error: "", switchPerspective: vi.fn() } }));
    expect(html).toContain("Sign in again to switch demo roles.");
    expect(html).toContain("Sign in again to continue the demo");
    expect(html.match(/disabled=""/g)).toHaveLength(3);
    expect(renderToStaticMarkup(createElement(DemoModeIndicator, { state }))).toContain("Demo mode");
  });

  it("shows sign-in choices after the demo organisation is replaced and requires a fresh controller", async () => {
    const actor = session();
    const previous = await createDemoControllerAuthorisation(actor);
    vi.stubEnv("LEVYTATE_DEMO_ORGANISATION_ID", differentOrganisation);
    fixture.organisations[0].id = differentOrganisation;
    fixture.memberships.forEach((member) => { member.organisation_id = differentOrganisation; });
    const state = await getDemoRoleSwitcherState(actor, previous);
    expect(state).toMatchObject({ currentRole: "Employer Admin", requiresReauthentication: true, expiresAt: 0 });
    expect(state.options.map((option) => option.role)).toEqual(["Employer Admin", "Line Manager", "Employee"]);
    await expect(switchDemoPerspective(actor, previous, "line_manager")).rejects.toMatchObject({ status: 401 });
    expect(fixture.session).not.toHaveBeenCalled();
    fixture.memberships[2].active = false;
    await expect(getDemoRoleSwitcherState(actor, previous)).rejects.toMatchObject({ code: "unauthorised" });
  });

  it("shows both roles in a blank workspace and enables each when its active local People record is imported", async () => {
    const actor = session();
    const token = await createDemoControllerAuthorisation(actor);
    fixture.people = [
      { organisation_id: differentOrganisation, email: managerEmail, status: "Active" },
      { organisation_id: organisationId, email: employeeEmail, status: "Archived" },
    ];
    const state = await getDemoRoleSwitcherState(actor, token);
    expect(state.awaitingPeopleRecords).toEqual(["line_manager", "employee"]);
    await expect(assertSalesDemoLoginAccess(adminEmail)).resolves.toBeUndefined();
    await expect(assertSalesDemoLoginAccess(managerEmail)).rejects.toMatchObject({ status: 409 });
    const html = renderToStaticMarkup(createElement(DemoPerspectiveMenu, { controller: { state, switchingTo: null, error: "", switchPerspective: vi.fn() } }));
    expect(html).toContain("Sam Carter");
    expect(html).toContain("Taylor Reed");
    expect(html.match(/disabled=""/g)).toHaveLength(3);
    await expect(switchDemoPerspective(actor, token, "line_manager")).rejects.toMatchObject({ status: 409 });
    expect(fixture.session).not.toHaveBeenCalled();
    expect(fixture.insert).toHaveBeenCalledTimes(1); // Initial controller only.
    fixture.people.push({ organisation_id: organisationId, email: managerEmail, status: "Active" });
    expect((await getDemoRoleSwitcherState(actor, token)).awaitingPeopleRecords).toEqual(["employee"]);
    await expect(assertSalesDemoLoginAccess(managerEmail)).resolves.toBeUndefined();
    await expect(switchDemoPerspective(actor, token, "line_manager")).resolves.toMatchObject({ state: { currentRole: "Line Manager" } });
    fixture.people[1].status = "Active";
    expect((await getDemoRoleSwitcherState(actor, token)).awaitingPeopleRecords).toEqual([]);
    await expect(switchDemoPerspective(actor, token, "employee")).resolves.toMatchObject({ state: { currentRole: "Employee" } });
  });

  it("rejects a forged signature and cannot use expiry guidance to read another tenant", async () => {
    const actor = session();
    const token = await createDemoControllerAuthorisation(actor);
    const [payload] = token.split(".");
    await expect(switchDemoPerspective(actor, `${payload}.invalid`, "employee")).rejects.toMatchObject({ status: 401 });
    fixture.memberships.forEach((row) => { row.organisation_id = differentOrganisation; });
    await expect(getDemoRoleSwitcherState(actor, undefined)).rejects.toMatchObject({ code: "unauthorised" });
    expect(fixture.session).not.toHaveBeenCalled();
  });
});

describe("legacy demo compatibility", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "feature/operational-rbac");
    vi.stubEnv("LEVYTATE_DEMO_CONTROLLER_EMAIL", "apprenticeshiplead.demo@levytate.test");
    vi.stubEnv("LEVYTATE_DEMO_ORGANISATION_ID", "");
    fixture.memberships[0] = { ...fixture.memberships[0], email: "apprenticeshiplead.demo@levytate.test", role: "Apprenticeship Lead" };
    fixture.organisations = [];
  });

  it("retains the original three perspectives and configured controller requirement", async () => {
    const actor = session("apprenticeshiplead.demo@levytate.test");
    const token = await createDemoControllerAuthorisation(actor);
    const state = await getDemoRoleSwitcherState(actor, token);
    expect(state.options.map((option) => option.role)).toEqual(["Apprenticeship Lead", "Line Manager", "Employee"]);
    await expect(createDemoControllerAuthorisation(session(employeeEmail))).rejects.toMatchObject({ code: "unauthorised" });
    await expect(switchDemoPerspective(actor, token, "employer_admin")).rejects.toMatchObject({ code: "invalid_request" });
    expect(salesDemoPerspectiveOptions).toHaveLength(3);
  });
});
