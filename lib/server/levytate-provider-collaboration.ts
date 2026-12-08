import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { LevyTateBetaSession } from "@/lib/levytate/config/beta-access";
import {
  providerHandoffActionSchema, providerShowcaseActionSchema,
  type ProviderHandoffItem, type ProviderShowcaseContent, type ProviderShowcaseEntry,
} from "@/lib/levytate/provider-collaboration";
import type { LevyTateProviderSession } from "@/lib/server/levytate-provider-auth";
import { activeProviderCatalogueOrganisationId, getProviderDeliveryWorkspace, getEmployerDeliveryWorkspace, isProviderDeliveryEnvironmentEnabled } from "@/lib/server/levytate-provider-delivery";
import {
  getLevyTateSupabaseConfig, supabaseSelect, supabaseInsert, supabaseUpdate,
  readRuntimeEnv,
} from "@/lib/server/levytate-supabase";

type ShowcaseRow={
 id:string;provider_id:string;provider_membership_id:string;linked_programme_id:string|null;
 content:ProviderShowcaseContent;status:"draft"|"submitted";revision:number;
 updated_at:string;submitted_at:string|null;
};
type HandoffRow={
 organisation_id:string;provider_id:string;learner_record_id:string;application_id:string;
 provider_membership_id:string;decision:NonNullable<ProviderHandoffItem["decision"]>;
 note:string;revision:number;responded_at:string;
};
type ProgrammeRow={id:string;provider_id:string;programme_name:string;linked_standard_id:string;record_status:string};
type StandardRow={id:string;status:string;funding_band:number|null;title:string};
type LearnerRow={
 organisation_id:string;id:string;employee_id:string;programme_id:string;provider_id:string;
 application_id:string;expected_start_date:string|null;lifecycle_status:string;record_status:string;
};
type ApplicationRow={id:string;employee_id:string;status:string};
type EmployeeRow={id:string;name:string};

const showcaseTable="levytate_provider_showcase_entries";
const handoffTable="levytate_provider_handoff_responses";

export class ProviderCollaborationError extends Error {
 constructor(message:string,readonly status=400){super(message);this.name="ProviderCollaborationError";}
}
function config(){
 const value=getLevyTateSupabaseConfig();
 if(!value)throw new ProviderCollaborationError("Provider collaboration is unavailable.",503);
 return value;
}
export function providerCollaborationEnabled(){
 if (readRuntimeEnv("LEVYTATE_PROVIDER_COLLABORATION_ENABLED") !== "true") return false;
 if (process.env.VERCEL_ENV === "production") return isProviderDeliveryEnvironmentEnabled();
 return process.env.VERCEL_ENV==="preview"
   && readRuntimeEnv("VERCEL_GIT_COMMIT_REF")==="codex/levytate-free-staging-20261124";
}
function assertEnabled(){
 if(!providerCollaborationEnabled())throw new ProviderCollaborationError("Provider collaboration is not available.",404);
}
function asShowcase(row:ShowcaseRow):ProviderShowcaseEntry {
 return {
  id:row.id,providerId:row.provider_id,linkedProgrammeId:row.linked_programme_id,
  status:row.status,revision:row.revision,content:row.content,
  updatedAt:row.updated_at,submittedAt:row.submitted_at,
 };
}
async function assignedProviderWorkspace(session:LevyTateProviderSession){
 assertEnabled();
 const workspace=await getProviderDeliveryWorkspace(session);
 if(!workspace?.employers.length)throw new ProviderCollaborationError("Your employer has not shared provider delivery access.",403);
 return workspace;
}
export async function getProviderShowcaseWorkspace(session:LevyTateProviderSession){
 const delivery=await assignedProviderWorkspace(session);
 const catalogueId = await activeProviderCatalogueOrganisationId();
 const [proposals,programmes]=await Promise.all([
  supabaseSelect<ShowcaseRow>(config(),showcaseTable,new URLSearchParams({
    select:"id,provider_id,provider_membership_id,linked_programme_id,content,status,revision,updated_at,submitted_at",
    provider_id:`eq.${session.providerId}`,order:"updated_at.desc",limit:"100",
  })),
  supabaseSelect<ProgrammeRow>(config(),"levytate_provider_programmes",new URLSearchParams({
    select:"id,provider_id,programme_name,linked_standard_id,record_status",
    organisation_id:`eq.${catalogueId}`,provider_id:`eq.${session.providerId}`,record_status:"eq.Active",order:"programme_name.asc",limit:"100",
  })),
 ]);
 return {
  provider:delivery.provider,
  canEdit:session.role==="Provider Admin",
  programmes:programmes.map(item=>({id:item.id,name:item.programme_name,standardId:item.linked_standard_id})),
  entries:proposals.map(asShowcase),
 };
}
export async function saveProviderShowcase(session:LevyTateProviderSession,raw:unknown) {
 const delivery=await assignedProviderWorkspace(session);
 if(delivery.provider.memberRole!=="Provider Admin")throw new ProviderCollaborationError("Provider Admin access is required to edit programmes.",403);
 const parsed=providerShowcaseActionSchema.safeParse(raw);
 if(!parsed.success)throw new ProviderCollaborationError("Check programme details and HTTPS marketing links.",400);
 const command=parsed.data;
 const [standards,existing]=await Promise.all([
  supabaseSelect<StandardRow>(config(),"levytate_apprenticeship_standards",new URLSearchParams({
   select:"id,status,funding_band,title",id:`eq.${command.content.standardId}`,limit:"2",
  })),
  supabaseSelect<ShowcaseRow>(config(),showcaseTable,new URLSearchParams({
   select:"*",id:`eq.${command.id}`,limit:"2",
  })),
 ]);
 if(standards.length!==1||standards[0].status!=="Approved for delivery"||!(standards[0].funding_band&&standards[0].funding_band>0))
  throw new ProviderCollaborationError("Choose a valid published standard with a funding band.",422);
 if(command.linkedProgrammeId){
  const catalogueId = await activeProviderCatalogueOrganisationId();
  const own=await supabaseSelect<ProgrammeRow>(config(),"levytate_provider_programmes",new URLSearchParams({
    select:"id,provider_id,programme_name,linked_standard_id,record_status",
    organisation_id:`eq.${catalogueId}`,id:`eq.${command.linkedProgrammeId}`,provider_id:`eq.${session.providerId}`,record_status:"eq.Active",limit:"2",
  }));
  if(own.length!==1||own[0].linked_standard_id!==command.content.standardId)
   throw new ProviderCollaborationError("The linked programme does not belong to your provider or standard.",403);
 }
 if(existing.length){
  const current=existing[0];
  if(current.provider_id!==session.providerId)throw new ProviderCollaborationError("Programme draft is outside your provider account.",403);
  const same=(current.revision===command.expectedRevision+1 || (current.revision===0&&command.expectedRevision===0))
    && current.status===command.status
    && current.linked_programme_id===command.linkedProgrammeId
    && isDeepStrictEqual(current.content,command.content);
  if(same)return asShowcase(current);
  if(current.revision!==command.expectedRevision)throw new ProviderCollaborationError("This programme was changed. Refresh before saving.",409);
  const updated=await supabaseUpdate<ShowcaseRow>(config(),showcaseTable,new URLSearchParams({
    id:`eq.${command.id}`,provider_id:`eq.${session.providerId}`,
    revision:`eq.${command.expectedRevision}`,
  }).toString(),{
    provider_membership_id:session.membershipId,linked_programme_id:command.linkedProgrammeId,
    content:command.content,status:command.status,
    submitted_at:command.status==="submitted"?new Date().toISOString():null,
    revision:command.expectedRevision+1,
  });
  if(updated.length!==1)throw new ProviderCollaborationError("Programme revision changed. Reload before editing.",409);
  return asShowcase(updated[0]);
 }
 if(command.expectedRevision!==0)throw new ProviderCollaborationError("The original programme draft is no longer available.",409);
 const created=await supabaseInsert<ShowcaseRow>(config(),showcaseTable,[{
   id:command.id,provider_id:session.providerId,provider_membership_id:session.membershipId,
   linked_programme_id:command.linkedProgrammeId,content:command.content,status:command.status,
   submitted_at:command.status==="submitted"?new Date().toISOString():null,revision:0,
 }]);
 if(created.length!==1)throw new ProviderCollaborationError("Programme submission could not be confirmed.",503);
 return asShowcase(created[0]);
}

export async function getProviderHandoffWorkspace(session:LevyTateProviderSession){
 const delivery=await assignedProviderWorkspace(session);
 const output:ProviderHandoffItem[]=[];
 for(const employer of delivery.employers.slice(0,30)){
  const learners=await supabaseSelect<LearnerRow>(config(),"levytate_learner_records",new URLSearchParams({
   select:"organisation_id,id,employee_id,programme_id,provider_id,application_id,expected_start_date,lifecycle_status,record_status",
   organisation_id:`eq.${employer.id}`,provider_id:`eq.${session.providerId}`,
   lifecycle_status:"eq.pre_enrolment",record_status:"eq.Active",order:"created_at.desc",limit:"150",
  }));
  const linked=learners.filter(item=>employer.programmes.some(p=>p.id===item.programme_id)&&item.application_id);
  if(!linked.length)continue;
  const [apps,people,responses]=await Promise.all([
    supabaseSelect<ApplicationRow>(config(),"levytate_applications",new URLSearchParams({
      select:"id,employee_id,status",organisation_id:`eq.${employer.id}`,
      id:`in.(${linked.map(i=>i.application_id).join(",")})`,limit:"150",
    })),
    supabaseSelect<EmployeeRow>(config(),"levytate_employees",new URLSearchParams({
      select:"id,name",organisation_id:`eq.${employer.id}`,
      id:`in.(${linked.map(i=>i.employee_id).join(",")})`,limit:"150",
    })),
    supabaseSelect<HandoffRow>(config(),handoffTable,new URLSearchParams({
      select:"organisation_id,provider_id,learner_record_id,application_id,provider_membership_id,decision,note,revision,responded_at",
      organisation_id:`eq.${employer.id}`,provider_id:`eq.${session.providerId}`,limit:"150",
    })),
  ]);
  const appsById=new Map(apps.map(item=>[item.id,item]));
  const names=new Map(people.map(item=>[item.id,item.name]));
  const saved=new Map(responses.map(item=>[item.learner_record_id,item]));
  for(const learner of linked){
    const app=appsById.get(learner.application_id);
    if(!app||app.status!=="Approved for Enrolment"||app.employee_id!==learner.employee_id)continue;
    const r=saved.get(learner.id);
    output.push({
      organisationId:employer.id,employerName:employer.name,
      learnerRecordId:learner.id,applicationId:learner.application_id,
      learnerName:names.get(learner.employee_id)??"Assigned learner",
      programmeName:employer.programmes.find(item=>item.id===learner.programme_id)?.name??"Approved programme",
      expectedStartDate:learner.expected_start_date??"",
      decision:r?.decision??null,note:r?.note??"",revision:r?.revision??0,
      respondedAt:r?.responded_at??null,
    });
  }
 }
 return {provider:delivery.provider,handoffs:output};
}
export async function respondToProviderHandoff(session:LevyTateProviderSession,raw:unknown){
 const parsed=providerHandoffActionSchema.safeParse(raw);
 if(!parsed.success)throw new ProviderCollaborationError("Choose an active referral and provide a reason of at least 12 characters.",400);
 const command=parsed.data;
 const available=await getProviderHandoffWorkspace(session);
 const current=available.handoffs.find(item=>item.organisationId===command.organisationId
   && item.learnerRecordId===command.learnerRecordId && item.applicationId===command.applicationId);
 if(!current)throw new ProviderCollaborationError("This employer has not shared the requested pre-enrolment handoff.",403);
 if(current.revision===command.expectedRevision+1
   && current.decision===command.decision && current.note===command.note)return current;
 if(current.revision!==command.expectedRevision)throw new ProviderCollaborationError("This referral has changed. Refresh before responding.",409);
 if(current.revision===0){
  const rows=await supabaseInsert<HandoffRow>(config(),handoffTable,[{
   organisation_id:command.organisationId,provider_id:session.providerId,
   learner_record_id:command.learnerRecordId,application_id:command.applicationId,
   provider_membership_id:session.membershipId,decision:command.decision,note:command.note,
   revision:1,
  }]);
  if(rows.length!==1)throw new ProviderCollaborationError("The referral acknowledgement was not confirmed.",503);
 }else{
  const rows=await supabaseUpdate<HandoffRow>(config(),handoffTable,new URLSearchParams({
    organisation_id:`eq.${command.organisationId}`,provider_id:`eq.${session.providerId}`,
    learner_record_id:`eq.${command.learnerRecordId}`,revision:`eq.${command.expectedRevision}`,
  }).toString(),{
    provider_membership_id:session.membershipId,decision:command.decision,note:command.note,revision:command.expectedRevision+1,
  });
  if(rows.length!==1)throw new ProviderCollaborationError("The referral was changed. Refresh before responding.",409);
 }
 const refreshed=await getProviderHandoffWorkspace(session);
 const saved=refreshed.handoffs.find(item=>item.organisationId===command.organisationId
   && item.learnerRecordId===command.learnerRecordId);
 if(!saved||saved.revision<=command.expectedRevision)throw new ProviderCollaborationError("The referral acknowledgement could not be confirmed. Refresh its saved status.",503);
 return saved;
}

export async function getEmployerProviderCollaboration(session:LevyTateBetaSession){
 assertEnabled();
 const delivery=await getEmployerDeliveryWorkspace(session);
 if(!delivery)throw new ProviderCollaborationError("Provider collaboration is not enabled for this employer.",404);
 const allowed=new Set(delivery.grants.filter(item=>item.enabled).map(item=>item.providerId));
 const showcase:ProviderShowcaseEntry[]=[];
 for(const providerId of [...allowed].slice(0,80)){
  const items=await supabaseSelect<ShowcaseRow>(config(),showcaseTable,new URLSearchParams({
   select:"id,provider_id,provider_membership_id,linked_programme_id,content,status,revision,updated_at,submitted_at",
   provider_id:`eq.${providerId}`,status:"eq.submitted",order:"updated_at.desc",limit:"100",
  }));
  showcase.push(...items.map(asShowcase));
 }
 // The employer's current workspace comes from the signed-in employer session
 // via the scoped provider-delivery service, not from a caller-supplied tenant ID.
 const scope=await import("@/lib/server/levytate-learner-lifecycle");
 const context=await scope.getLearnerLifecycleServerContext(session);
 const handoffs=await supabaseSelect<HandoffRow>(config(),handoffTable,new URLSearchParams({
  select:"organisation_id,provider_id,learner_record_id,application_id,provider_membership_id,decision,note,revision,responded_at",
  organisation_id:`eq.${context.organisation.id}`,order:"responded_at.desc",limit:"100",
 }));
 const clean=handoffs.filter(row=>allowed.has(row.provider_id));
 return {
  showcase,
  handoffs:clean.map(row=>({
    organisationId:row.organisation_id,providerId:row.provider_id,
    providerName:delivery.grants.find(item=>item.providerId===row.provider_id)?.providerName??"Selected provider",
    learnerRecordId:row.learner_record_id,applicationId:row.application_id,
    decision:row.decision,note:row.note,respondedAt:row.responded_at,revision:row.revision,
  })),
 };
}
