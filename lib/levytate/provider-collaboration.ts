import { z } from "zod";

const safeHttps = z.string().url().max(1400).refine(value=>{
  try{
    const parsed=new URL(value);
    return parsed.protocol==="https:" && !parsed.username && !parsed.password
      && !["localhost","127.0.0.1","::1"].includes(parsed.hostname.toLowerCase());
  }catch{return false;}
},"Use a public HTTPS link to the provider's published material.");

const nonempty = (max:number)=>z.string().trim().min(2).max(max);

export const providerMarketingLinkSchema=z.object({
  label:nonempty(90),
  url:safeHttps,
  type:z.enum(["brochure","course_guide","case_study","video","presentation","website","other"]),
}).strict();

export const providerShowcaseContentSchema=z.object({
  title:nonempty(160),
  standardId:z.string().trim().regex(/^ST[0-9]{4,5}$/,"Choose a published apprenticeship standard."),
  overview:z.string().trim().min(30).max(1800),
  targetRoles:z.array(nonempty(120)).max(12),
  keyOutcomes:z.array(nonempty(180)).max(12),
  deliveryModels:z.array(nonempty(70)).max(8),
  regions:z.array(nonempty(100)).max(12),
  trainingMonths:z.number().int().min(1).max(72),
  startOptions:z.string().trim().max(300),
  cohortCapacity:z.string().trim().max(300),
  learnerSupport:z.string().trim().max(1000),
  employerSupport:z.string().trim().max(1000),
  assessmentApproach:z.string().trim().max(700),
  workplaceCommitment:z.string().trim().max(700),
  qualityEvidence:z.string().trim().max(700),
  priceNotes:z.string().trim().max(500),
  marketingLinks:z.array(providerMarketingLinkSchema).max(12),
}).strict();

export const providerShowcaseActionSchema=z.object({
  id:z.string().uuid(),
  linkedProgrammeId:z.string().trim().min(1).max(200).nullable(),
  expectedRevision:z.number().int().min(0).max(10000),
  status:z.enum(["draft","submitted"]),
  content:providerShowcaseContentSchema,
}).strict();

export const providerHandoffActionSchema=z.object({
  organisationId:z.string().uuid(),
  learnerRecordId:z.string().trim().min(1).max(200),
  applicationId:z.string().trim().min(1).max(200),
  expectedRevision:z.number().int().min(0).max(10000),
  decision:z.enum(["accepted_for_onboarding","more_information_required","declined"]),
  note:z.string().trim().min(12).max(1200),
}).strict();

export type ProviderShowcaseContent=z.infer<typeof providerShowcaseContentSchema>;
export type ProviderShowcaseAction=z.infer<typeof providerShowcaseActionSchema>;
export type ProviderHandoffAction=z.infer<typeof providerHandoffActionSchema>;

export type ProviderShowcaseEntry={
  id:string;providerId:string;linkedProgrammeId:string|null;
  status:"draft"|"submitted";revision:number;content:ProviderShowcaseContent;
  updatedAt:string;submittedAt:string|null;
};
export type ProviderHandoffItem={
  organisationId:string;employerName:string;learnerRecordId:string;applicationId:string;
  learnerName:string;programmeName:string;expectedStartDate:string;
  decision:ProviderHandoffAction["decision"]|null;note:string;revision:number;
  respondedAt:string|null;
};
export const providerHandoffDecisionLabel:Record<ProviderHandoffAction["decision"],string>={
  accepted_for_onboarding:"Accepted for onboarding",
  more_information_required:"More information requested",
  declined:"Unable to proceed",
};
