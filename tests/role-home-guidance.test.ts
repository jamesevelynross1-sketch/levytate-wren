import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyMvpWorkspace, type MvpApplication, type MvpEmployee } from "@/lib/levytate/mvp/workspace";

const store = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/components/levytate-mvp/MvpWorkspaceStore", () => ({ useMvpWorkspace: () => store.current, WorkspaceSessionRecovery: () => null }));
vi.mock("@/components/levytate-mvp/ManagerActionsHome", () => ({ ManagerActionsHome: () => null }));
import { EmployeeHomeModule } from "@/components/levytate-mvp/EmployeeExperienceModule";
import { LineManagerHomeModule } from "@/components/levytate-mvp/DashboardSettingsModules";

const at = "2026-11-28T10:00:00Z";
function person(id: string, changes: Partial<MvpEmployee> = {}): MvpEmployee {
  return { id, employeeNumber: id, email: `${id}@example.invalid`, name: `Fictional ${id}`, jobTitle: "Operations colleague", roleId: "role", managerId: "manager", department: "Operations", site: "North", platformRole: "Employee", status: "Active", startDate: "", createdAt: at, updatedAt: at, ...changes };
}
function application(employeeId: string): MvpApplication {
  return { id: `application-${employeeId}`, employeeId, apprenticeshipStandardId: "synthetic-standard", status: "Awaiting Manager Review", currentOwner: "Line Manager", reason: "A recorded role development goal", careerGoal: "", supportRequired: "", managerNote: "", submittedAt: at, updatedAt: at, history: [] };
}
function workspace() {
  const data = createEmptyMvpWorkspace();
  data.employees = []; data.roles = []; data.providers = []; data.providerProgrammes = [];
  return data;
}
function renderManager() { return renderToStaticMarkup(createElement(LineManagerHomeModule, { onNavigate: vi.fn(), onOpenApplicationReview: vi.fn() })); }
beforeEach(() => { store.current = { data: workspace(), meta: { storageMode: "supabase", userEmail: "manager@example.invalid", userRole: "Line Manager", organisationId: "fictional-tenant" } }; });

describe("record-based role introductions on the actual homes", () => {
  it("does not present a clear approval queue when a manager account has no People link", () => {
    const data = workspace(); data.employees = [person("report")]; data.applications = [application("report")]; store.current.data = data;
    const html = renderManager();
    expect(html).toContain("Your manager account needs linking.");
    expect(html).toContain("Next owner: Your Apprenticeship Lead");
    expect(html).toContain("manager-getting-started");
    expect(html).not.toContain("Your approval queue is clear");
    expect(html).not.toContain("A recorded role development goal");
  });

  it("does not pick the first manager when the active account linkage is ambiguous", () => {
    const data = workspace();
    data.employees = [person("manager", { platformRole: "Line Manager", managerId: "" }), person("duplicate", { email: "MANAGER@example.invalid", platformRole: "Line Manager" }), person("report")];
    data.applications = [application("report")]; store.current.data = data;
    const html = renderManager();
    expect(html).toContain("Your manager account needs linking.");
    expect(html).not.toContain("Open review for Fictional report");
  });

  it("distinguishes an unassigned team from a clear queue and excludes archived reports", () => {
    const data = workspace(); data.employees = [person("manager", { platformRole: "Line Manager", managerId: "" }), person("archived", { status: "Archived" })];
    data.applications = [application("archived")]; store.current.data = data;
    const html = renderManager();
    expect(html).toContain("Your team has not been assigned yet.");
    expect(html).toContain("no active direct reports are assigned");
    expect(html).not.toContain("Your approval queue is clear");
    expect(html).not.toContain("Open review for Fictional archived");
  });

  it("keeps a real manager decision primary and derives guide counts only from active direct reports", () => {
    const data = workspace(); data.employees = [person("manager", { platformRole: "Line Manager", managerId: "" }), person("report"), person("other", { managerId: "different-manager" }), person("archived", { status: "Archived" })];
    data.applications = [application("report"), application("other"), application("archived")]; store.current.data = data;
    const html = renderManager();
    expect(html).toContain("What needs my decision today?");
    expect(html).toContain("1 active direct report · 1 application awaiting your review");
    expect(html).toContain("Open review for Fictional report");
    expect(html).not.toContain("Open review for Fictional other");
    expect(html).not.toContain("Open review for Fictional archived");
    expect(html).toContain("It does not enrol the employee or start training");
  });

  it("explains missing employee linkage and avoids offering application preparation", () => {
    store.current.meta = { storageMode: "supabase", userEmail: "employee@example.invalid", userRole: "Employee" };
    const html = renderToStaticMarkup(createElement(EmployeeHomeModule, { onNavigate: vi.fn() }));
    expect(html).toContain("Employee setup required");
    expect(html).toContain("employee-getting-started");
    expect(html).toContain("Read employee guidance");
    expect(html).not.toContain(">Prepare application<");
  });

  it("does not say no programmes exist when published choices still need a role mapping", () => {
    const data = workspace(); data.employees = [person("employee", { managerName: "Fictional manager" })];
    data.organisationProgrammes = [{ programmeId: "programme", providerId: "provider", status: "Active", selectedAt: at, updatedAt: at }];
    store.current.data = data; store.current.meta = { storageMode: "supabase", userEmail: "employee@example.invalid", userRole: "Employee" };
    const html = renderToStaticMarkup(createElement(EmployeeHomeModule, { onNavigate: vi.fn() }));
    expect(html).toContain("Find the right programme for your role.");
    expect(html).toContain("Line manager: Fictional manager");
    expect(html).not.toContain("No apprenticeship programme is available yet");
    expect(html).not.toContain(">Prepare application<");
  });
});
