import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { ProviderCollaborationWorkspace } from "@/components/levytate-provider/ProviderCollaborationWorkspace";
import {
  providerShowcaseActionSchema,providerHandoffActionSchema,providerHandoffDecisionLabel,
  type ProviderShowcaseContent,
} from "@/lib/levytate/provider-collaboration";

const id="3fde3629-5fc0-4588-81f4-d2858cd9a24c";
const key="9dc51f70-be8a-4dfe-8ec0-5ec4c6f10893";
const content:ProviderShowcaseContent={
 title:"Data Analyst Apprenticeship — fictional provider",standardId:"ST0118",
 overview:"Build stronger operational reporting, quality controls and practical data storytelling for employers.",
 targetRoles:["Data analyst","Operations analyst"],keyOutcomes:["Actionable reporting"],
 deliveryModels:["Blended"],regions:["North of England"],trainingMonths:24,
 startOptions:"Monthly enrolment enquiries",cohortCapacity:"15 participants per cohort",
 learnerSupport:"Monthly coaching",employerSupport:"Quarterly tripartite reviews",
 assessmentApproach:"End-point assessment and workplace project",
 workplaceCommitment:"Protected learning time",qualityEvidence:"Sample provider results — unverified",
 priceNotes:"Subject to employer agreement",
 marketingLinks:[{label:"Official standard reference",url:"https://skillsengland.education.gov.uk/apprenticeships/st0118-v1-1",type:"other"}],
};
const showcaseAction={
 id:key,linkedProgrammeId:"sales-demo-data-analyst",
 expectedRevision:0,status:"draft",content,
};
const handoff={
 organisationId:id,learnerRecordId:"learner-123",applicationId:"application-123",
 expectedRevision:0,decision:"accepted_for_onboarding",
 note:"Provider can now begin employer-led onboarding checks.",
};

describe("provider collaboration: programme and marketing integrity",()=>{
 it("accepts detailed apprenticeship showcases, business outcomes, support and approved marketing links",()=>{
  expect(providerShowcaseActionSchema.safeParse(showcaseAction).success).toBe(true);
  expect(providerShowcaseActionSchema.safeParse({...showcaseAction,status:"submitted"}).success).toBe(true);
 });
 it("rejects insecure marketing links, extra private data, and unsafe programme edits",()=>{
  for(const url of ["http://example.org","javascript:alert(1)","https://localhost/private","https://127.0.0.1/file"]) {
   expect(providerShowcaseActionSchema.safeParse({...showcaseAction,content:{...content,marketingLinks:[{...content.marketingLinks[0],url}]}}).success).toBe(false);
  }
  expect(providerShowcaseActionSchema.safeParse({...showcaseAction,organisationId:id}).success).toBe(false);
  expect(providerShowcaseActionSchema.safeParse({...showcaseAction,content:{...content,learnerProgress:99}}).success).toBe(false);
  expect(providerShowcaseActionSchema.safeParse({...showcaseAction,content:{...content,standardId:"fake"}}).success).toBe(false);
  expect(providerShowcaseActionSchema.safeParse({...showcaseAction,content:{...content,marketingLinks:Array(13).fill(content.marketingLinks[0])}}).success).toBe(false);
  expect(providerShowcaseActionSchema.safeParse({...showcaseAction,expectedRevision:-1}).success).toBe(false);
 });
 it("does not accept private marketing files or arbitrary storage identifiers via the editor",()=>{
  const invalid={...showcaseAction,content:{...content,upload:{bucket:"public",path:"private.pdf"}}};
  expect(providerShowcaseActionSchema.safeParse(invalid).success).toBe(false);
 });

 it("restricts provider onboarding to a reasoned, versioned acknowledgement rather than an enrolment command",()=>{
  expect(providerHandoffActionSchema.safeParse(handoff).success).toBe(true);
  for(const decision of ["enrolled","approve_funding","start_training","accept"]) {
    expect(providerHandoffActionSchema.safeParse({...handoff,decision}).success).toBe(false);
  }
  expect(providerHandoffActionSchema.safeParse({...handoff,note:"yes"}).success).toBe(false);
  expect(providerHandoffActionSchema.safeParse({...handoff,programmeId:"other-provider"}).success).toBe(false);
  expect(providerHandoffActionSchema.safeParse({...handoff,expectedRevision:-2}).success).toBe(false);
  expect(providerHandoffDecisionLabel.accepted_for_onboarding).toBe("Accepted for onboarding");
 });
 it("renders genuinely distinct provider programme and handoff perspectives",()=>{
  const markup=renderToStaticMarkup(createElement(ProviderCollaborationWorkspace,{
    initialShowcase:{
      provider:{id:"sales-demo-northstar-provider",name:"Northstar Learning Partner (fictional demo)",memberRole:"Provider Admin"},
      canEdit:true,
      programmes:[{id:"sales-demo-data-analyst",name:"Data Analyst · Demonstration programme",standardId:"ST0118"}],
      entries:[],
    },
    initialHandoffs:{
      provider:{id:"sales-demo-northstar-provider",name:"Northstar Learning Partner (fictional demo)",memberRole:"Provider Admin"},
      handoffs:[{
       organisationId:id,employerName:"Northstar Manufacturing · Demo",learnerRecordId:"learner-123",
       applicationId:"application-123",learnerName:"Taylor Reed",
       programmeName:"Data Analyst · Demonstration programme",expectedStartDate:"2027-03-01",
       decision:null,note:"",revision:0,respondedAt:null,
      }],
    },
  }));
  expect(markup).toContain('data-testid="provider-collaboration-workspace"');
  expect(markup).toContain("Programmes &amp; marketing");
  expect(markup).toContain("Resource library");
  expect(markup).toContain("Onboarding handoffs");
  expect(markup).toContain("Add programme");
  expect(markup).toContain("employer");
  expect(markup).toContain("fictional");
 });
 it("keeps provider-to-employer authority explicit in server boundary",()=>{
  const server=readFileSync(new URL("../lib/server/levytate-provider-collaboration.ts",import.meta.url),"utf8");
  const schema=readFileSync(new URL("../supabase/candidates/provider-collaboration-demo-v1-20261130.sql",import.meta.url),"utf8");
  expect(server).toContain("session.providerId");
  expect(server).toContain("session.membershipId");
  expect(server).toContain("getProviderDeliveryWorkspace(session)");
  expect(server).toContain("getEmployerDeliveryWorkspace(session)");
  expect(server).toContain('process.env.VERCEL_ENV==="preview"');
  expect(server).toContain("isDeepStrictEqual(current.content,command.content)");
  expect(schema).toContain("force row level security");
  expect(schema).toContain("revoke all on public.levytate_provider_handoff_responses from public,anon,authenticated;");
  expect(schema).toContain("l.lifecycle_status='pre_enrolment'");
  expect(schema).toContain("a.status='Approved for Enrolment'");
  expect(schema).toContain("provider_delivery_enabled=true");
 });
});
