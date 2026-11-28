import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultApplicationWorkflow } from "@/lib/levytate/application-workflows/domain";
import { hydrateApprenticeshipStandards, resetApprenticeshipStandards } from "@/lib/levytate/domain/apprenticeship-standards";
import type { ApprenticeshipStandard, ProviderCatalogueRecord, ProviderProgramme } from "@/lib/levytate/domain";
import { createEmptyMvpWorkspace, type MvpApplication, type MvpEmployee } from "@/lib/levytate/mvp/workspace";

const store = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/components/levytate-mvp/MvpWorkspaceStore", () => ({ useMvpWorkspace: () => store.current, WorkspaceSessionRecovery: () => null }));
import { ApplicationsModule } from "@/components/levytate-mvp/ApplicationsModule";

const at = "2026-11-28T11:00:00Z";
const standard = { id: "ST-FIXTURE", referenceCode: "ST-FIXTURE", title: "Fictional chosen standard", level: 4, status: "Live" } as ApprenticeshipStandard;
const person: MvpEmployee = { id: "applicant", employeeNumber: "001", email: "applicant@example.invalid", name: "Fictional Applicant", jobTitle: "Reporting analyst", roleId: "", managerId: "manager", department: "Operations", site: "North site", platformRole: "Employee", status: "Active", startDate: "", createdAt: at, updatedAt: at };

function application(): MvpApplication {
  const version = createDefaultApplicationWorkflow("fictional-tenant", at);
  version.steps[2] = { ...version.steps[2], label: "Employer Admin final approval", responsibleRole: "Employer Admin" };
  return { id: "review-application", employeeId: person.id, apprenticeshipStandardId: standard.id, status: "Awaiting Final Approval", currentOwner: "Employer Admin", reason: "Improve the reliability of weekly reporting.", careerGoal: "Lead a practical data improvement project.", supportRequired: "A protected weekly learning block and manager check-ins.", managerNote: "Recorded applicant context.", submittedAt: at, updatedAt: at, history: [], workflow: { version, instance: { id: "instance", organisationId: version.organisationId, applicationId: "review-application", workflowVersionId: version.id, currentStepId: version.steps[2].id, state: "active", lockVersion: 2, lastProgressedAt: at } } };
}
function workspace(app = application()) {
  const data = createEmptyMvpWorkspace();
  data.employees = [person, { ...person, id: "manager", name: "Fictional Manager", email: "manager@example.invalid", managerId: "", platformRole: "Line Manager" }];
  data.roles = []; data.applications = [app];
  data.providers = [{ providerId: "provider", providerName: "Fictional Provider", status: "Active", verificationStatus: "verified", lastVerified: at }] as ProviderCatalogueRecord[];
  data.providerProgrammes = [
    { id: "published-offer", providerId: "provider", programmeName: "Fictional published option", linkedStandardId: standard.id, linkedStandardIds: [standard.id], status: "Active", recordStatus: "Active", verificationStatus: "LevyTate reviewed" },
    { id: "unpublished-offer", providerId: "provider", programmeName: "Unpublished offer must not be implied", linkedStandardId: standard.id, linkedStandardIds: [standard.id], status: "Active", recordStatus: "Active", verificationStatus: "LevyTate reviewed" },
  ] as ProviderProgramme[];
  data.organisationProviders = [{ providerId: "provider", status: "Active", selectedAt: at, updatedAt: at }];
  data.organisationProgrammes = [{ programmeId: "published-offer", providerId: "provider", status: "Active", selectedAt: at, updatedAt: at }];
  return data;
}
function modal() {
  const html = renderToStaticMarkup(createElement<NonNullable<Parameters<typeof ApplicationsModule>[0]>>(ApplicationsModule, { initialApplicationId: "review-application" }));
  const start = html.indexOf('role="dialog"');
  expect(start).toBeGreaterThan(-1);
  return html.slice(start);
}
beforeEach(() => {
  hydrateApprenticeshipStandards([standard]);
  store.current = { data: workspace(), meta: { storageMode: "supabase", userEmail: "admin@example.invalid", userRole: "Employer Admin" } };
});
afterEach(() => resetApprenticeshipStandards());

describe("configured workflow application review", () => {
  it("puts the applicant, selected pathway and recorded answers before the decision", () => {
    const html = modal();
    for (const text of [person.name, person.jobTitle, person.department, person.site, standard.title, application().reason, application().careerGoal, application().supportRequired]) expect(html).toContain(text);
    expect(html.indexOf("Reason and business benefit")).toBeLessThan(html.indexOf("Decision note"));
    expect(html).toContain("Published programme options");
    expect(html).toContain("Fictional published option");
    expect(html).not.toContain("Unpublished offer must not be implied");
    expect(html).toContain("The programme and provider are confirmed during pre-enrolment");
    expect(html).toContain("Your review does not edit them");
    expect(html.match(/<textarea/g)).toHaveLength(1);
    expect(html).toContain(">Approve</button>");
  });

  it("keeps existing answers and the selected standard visible after programme publication is removed", () => {
    const data = workspace(); data.organisationProgrammes = []; store.current.data = data;
    const html = modal();
    expect(html).toContain(standard.title);
    expect(html).toContain(application().reason);
    expect(html).toContain("No current published provider option is recorded");
    expect(html).not.toContain("Fictional published option");
    expect(html).toContain(">Approve</button>");
  });

  it.each([
    { userEmail: "applicant@example.invalid", userRole: "Employer Admin" },
    { userEmail: "viewer@example.invalid", userRole: "Department Head" },
  ])("does not add decision authority for $userEmail", (identity) => {
    store.current.meta = { storageMode: "supabase", ...identity };
    const html = modal();
    expect(html).toContain(application().reason);
    expect(html).not.toContain(">Approve</button>");
    expect(html).not.toContain(">Decline</button>");
  });

  it("preserves Continue for a configured manager review instead of inventing an approval action", () => {
    const app = application(); app.status = "Awaiting Manager Review"; app.currentOwner = "Line Manager"; app.workflow!.instance.currentStepId = app.workflow!.version.steps[1].id;
    store.current.data = workspace(app); store.current.meta = { storageMode: "supabase", userEmail: "manager@example.invalid", userRole: "Line Manager" };
    const html = modal();
    expect(html).toContain(application().supportRequired);
    expect(html).toContain(">Continue</button>");
    expect(html).toContain(">Request information</button>");
    expect(html).not.toContain(">Approve</button>");
  });
});
