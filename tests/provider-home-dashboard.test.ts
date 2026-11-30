import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ProviderHomeDashboard } from "@/components/levytate-provider/ProviderHomeDashboard";
import type { ProviderDeliveryWorkspace } from "@/lib/levytate/provider-delivery";
import type { ProviderHandoffItem, ProviderShowcaseEntry } from "@/lib/levytate/provider-collaboration";

const provider = { id: "sales-demo-northstar-provider", name: "Northstar Learning Partner · Demo", memberRole: "Provider Admin" };
const organisationId = "3fde3629-5fc0-4588-81f4-d2858cd9a24c";

const delivery: ProviderDeliveryWorkspace = {
  provider,
  employers: [{
    id: organisationId,
    name: "Northstar Manufacturing · Demo",
    programmes: [{ id: "sales-demo-data-analyst", name: "Data Analyst" }],
    learners: [{ id: "learner-riley", name: "Riley", status: "enrolled", programmeName: "Data Analyst" }],
    updates: [{
      id: "9f2a379a-6ab7-42ed-8be9-335ec3e385b5",
      organisationId,
      providerId: provider.id,
      kind: "learner_progress",
      targetId: "learner-riley",
      reportDate: "2026-11-30",
      payload: { reportDate: "2026-11-30", actualProgressPercentage: 45, summary: "Evidenced progress from workplace reviews." },
      status: "pending",
      submittedAt: "2026-11-30T10:40:00.000Z",
      reviewedAt: null,
      requestKey: "7df0ec4d-d783-4f32-b798-9bd7472b9a4b",
      promotedProgressId: null,
    }],
  }],
};

const handoffs: ProviderHandoffItem[] = [{
  organisationId,
  employerName: "Northstar Manufacturing · Demo",
  learnerRecordId: "learner-taylor",
  applicationId: "application-taylor",
  learnerName: "Taylor Reed",
  programmeName: "Data Analyst",
  expectedStartDate: "2027-01-10",
  decision: null, note: "", revision: 0, respondedAt: null,
}];

const showcases: ProviderShowcaseEntry[] = [{
  id: "8b0068c3-8d82-4ba7-833b-50a601b39fb9",
  providerId: provider.id,
  linkedProgrammeId: "sales-demo-data-analyst",
  status: "submitted",
  revision: 0,
  updatedAt: "2026-11-30T10:25:00Z",
  submittedAt: "2026-11-30T10:25:00Z",
  content: {
    title: "Data Analyst Apprenticeship",
    standardId: "ST0118",
    overview: "Build practical capability across analysis, reporting and insight projects.",
    targetRoles: ["Analyst"], keyOutcomes: ["Practical reporting"],
    deliveryModels: ["Blended"], regions: ["England"],
    trainingMonths: 24, startOptions: "Monthly", cohortCapacity: "12",
    learnerSupport: "Coaching", employerSupport: "Regular reviews",
    assessmentApproach: "Project", workplaceCommitment: "Protected learning",
    qualityEvidence: "Fictional demonstration", priceNotes: "Ask provider",
    marketingLinks: [{ label: "Programme brochure", url: "https://example.org/brochure.pdf", type: "brochure" }],
  },
}];

describe("connected provider home: existing four-role staging demo", () => {
  it("renders authorised learner, provider handoff, marketing and employer review data", () => {
    const html = renderToStaticMarkup(createElement(ProviderHomeDashboard, {
      delivery, showcases, handoffs, collaborationAvailable: true,
    }));
    expect(html).toContain('data-testid="provider-home-dashboard"');
    expect(html).toContain("Northstar Learning Partner");
    expect(html).toContain("Taylor Reed");
    expect(html).toContain("Data Analyst Apprenticeship");
    expect(html).toContain("Reports awaiting review");
    expect(html).toContain("Evidenced progress from workplace reviews");
    expect(html).toContain("/levytate/provider/collaboration?tab=handoffs");
    expect(html).toContain("/levytate/provider/collaboration?tab=resources");
    expect(html).toContain("/levytate/provider/delivery");
    expect(html).toContain("not yet an enrolment or levy commitment");
  });

  it("hides collaboration actions when the capability is unavailable", () => {
    const html = renderToStaticMarkup(createElement(ProviderHomeDashboard, {
      delivery, showcases: [], handoffs: [], collaborationAvailable: false,
    }));
    expect(html).not.toContain("/levytate/provider/collaboration");
    expect(html).toContain("/levytate/provider/delivery");
    expect(html).toContain("Applications become available once your provider is connected to an employer.");
  });

  it("retains server-side identity, employer scoping and the separate Requests experience", () => {
    const route = readFileSync(new URL("../app/levytate/provider/page.tsx", import.meta.url), "utf8");
    expect(route).toContain("readAuthorisedLevyTateProviderSession");
    expect(route).toContain("getProviderDeliveryWorkspace(session)");
    expect(route).toContain("getProviderShowcaseWorkspace(session)");
    expect(route).toContain("getProviderHandoffWorkspace(session)");
    expect(route).toContain("requests?.requestsEnabled");
    expect(route).not.toContain("LEVYTATE_BETA_CODE");
  });
});
