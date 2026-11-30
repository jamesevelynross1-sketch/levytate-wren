"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FileText, RefreshCw, ShieldCheck } from "lucide-react";
import { authenticatedClientFetch, type ClientIdentity } from "@/lib/levytate/client-session";
import { providerHandoffDecisionLabel, type ProviderShowcaseEntry, type ProviderHandoffAction } from "@/lib/levytate/provider-collaboration";

type EmployerHandoff = {
 organisationId:string;providerId:string;providerName:string;learnerRecordId:string;applicationId:string;
 decision:ProviderHandoffAction["decision"];note:string;respondedAt:string;revision:number;
};
type Workspace = {showcase:ProviderShowcaseEntry[];handoffs:EmployerHandoff[]};
type Payload = {ok?:boolean;workspace?:Workspace;message?:string};

export function EmployerProviderShowcasePreview({identity}:{identity:ClientIdentity}){
 const [workspace,setWorkspace]=useState<Workspace|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
   setLoading(true);setError("");
   try{
     const response=await authenticatedClientFetch("/api/levytate-employer/provider-collaboration",{},identity);
     if(response.status===404){setWorkspace(null);return;}
     const body=await response.json().catch(()=>null) as Payload|null;
     if(!response.ok||!body?.ok||!Array.isArray(body.workspace?.showcase)||!Array.isArray(body.workspace?.handoffs)){
       throw Error(body?.message||"Provider-submitted evidence is temporarily unavailable.");
     }
     setWorkspace(body.workspace);
   }catch(cause){setError(cause instanceof Error?cause.message:"Could not load provider-submitted information.");}
   finally{setLoading(false);}
 },[identity.email,identity.organisationId]);
 useEffect(()=>{void load();},[load]);

 if(!workspace&&!error)return null;
 const hasContent=Boolean(workspace?.showcase.length||workspace?.handoffs.length);
 return <section data-testid="employer-provider-showcase-preview" className="lt-panel min-w-0 p-5 sm:p-7">
   <div className="flex flex-wrap items-start justify-between gap-3">
     <div><p className="lt-eyebrow">Provider evidence · employer oversight</p>
       <h2 className="mt-1 text-xl font-semibold">Programme showcase & onboarding replies</h2>
       <p className="mt-2 max-w-3xl text-sm leading-6 text-lt-muted">Review what the provider has proposed about its programmes, materials and delivery readiness. Provider submissions are not automatically added to the verified catalogue or official learner timeline.</p>
     </div>
     <button type="button" disabled={loading} onClick={()=>void load()} aria-label="Refresh provider programme proposals" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-lt-border px-3 text-xs font-semibold disabled:opacity-50"><RefreshCw size={15}/>Refresh</button>
   </div>
   {error?<p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{error}</p>:null}
   {!hasContent&&!error?<p className="mt-4 rounded-xl border border-dashed border-lt-border p-4 text-sm text-lt-muted">No programme submissions or provider handoff replies yet. Providers can submit information from their own workspace after access is granted.</p>:null}
   {workspace?.showcase.length?<div className="mt-5">
     <h3 className="flex items-center gap-2 text-sm font-semibold"><FileText size={17} className="text-lt-accent"/> Provider programme proposals <span className="rounded-full bg-lt-soft px-2 text-xs">{workspace.showcase.length}</span></h3>
     <div className="mt-3 grid gap-3 md:grid-cols-2">{workspace.showcase.map(item=><article key={item.id} className="min-w-0 rounded-xl border border-lt-border bg-white p-4">
       <p className="text-xs font-semibold uppercase tracking-wide text-lt-accent">Provider-submitted · awaiting catalogue review</p>
       <h4 className="mt-2 font-semibold">{item.content.title}</h4>
       <p className="mt-1 text-xs text-lt-muted">{item.content.standardId} · {item.content.trainingMonths} months</p>
       <p className="mt-3 text-sm leading-6 text-lt-secondary">{item.content.overview}</p>
       <dl className="mt-3 grid gap-2 text-xs text-lt-secondary">
         <div><dt className="font-semibold">Business outcomes</dt><dd>{item.content.keyOutcomes.join(", ")||"To confirm"}</dd></div>
         <div><dt className="font-semibold">Delivery coverage</dt><dd>{item.content.regions.join(", ")||"To confirm"}</dd></div>
         <div><dt className="font-semibold">Learner support</dt><dd>{item.content.learnerSupport||"To confirm"}</dd></div>
       </dl>
       {item.content.marketingLinks.length?<div className="mt-4 flex flex-wrap gap-3 border-t border-lt-border pt-3">{item.content.marketingLinks.map(link=>
         <a href={link.url} target="_blank" rel="noopener noreferrer" key={link.url} className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-lt-accent">{link.label}<ExternalLink size={13}/></a>)}</div>:null}
     </article>)}</div>
   </div>:null}
   {workspace?.handoffs.length?<div className="mt-6">
     <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={17} className="text-lt-accent"/> Provider onboarding responses</h3>
     <div className="mt-3 grid gap-2">{workspace.handoffs.map(item=><article key={item.providerId+item.learnerRecordId} className="rounded-xl border border-lt-border bg-white p-4">
       <p className="text-sm font-semibold">{item.providerName} · {providerHandoffDecisionLabel[item.decision]}</p>
       <p className="mt-1 text-xs text-lt-muted">Employer-authorised referral · recorded {item.respondedAt.slice(0,10)}</p>
       <p className="mt-2 text-sm leading-6 text-lt-secondary">{item.note}</p>
       <p className="mt-2 text-xs text-lt-muted">Provider acknowledgement only. Employer enrolment and funding checks remain separate.</p>
     </article>)}</div>
   </div>:null}
 </section>;
}
