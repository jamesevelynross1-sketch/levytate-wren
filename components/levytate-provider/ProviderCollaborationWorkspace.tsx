"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BookOpen, ClipboardCheck, ExternalLink, FileText, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { LevyTateLogo } from "@/components/levytate-demo/PlatformShell";
import {
  providerHandoffActionSchema,providerHandoffDecisionLabel,providerShowcaseActionSchema,
  type ProviderHandoffAction,type ProviderHandoffItem,
  type ProviderShowcaseAction,type ProviderShowcaseContent,type ProviderShowcaseEntry,
} from "@/lib/levytate/provider-collaboration";

type Showcase={
 provider:{id:string;name:string;memberRole:string};canEdit:boolean;
 programmes:{id:string;name:string;standardId:string}[];
 entries:ProviderShowcaseEntry[];
};
type HandoffWorkspace={provider:{id:string;name:string;memberRole:string};handoffs:ProviderHandoffItem[]};
type MarketingLink=ProviderShowcaseContent["marketingLinks"][number];
type Editor={id:string;linkedProgrammeId:string;expectedRevision:number;content:ProviderShowcaseContent};

const emptyContent:ProviderShowcaseContent={
 title:"",standardId:"ST0118",overview:"",targetRoles:[],keyOutcomes:[],
 deliveryModels:[],regions:[],trainingMonths:24,startOptions:"",cohortCapacity:"",
 learnerSupport:"",employerSupport:"",assessmentApproach:"",
 workplaceCommitment:"",qualityEvidence:"",priceNotes:"",marketingLinks:[],
};
const textArea="mt-1.5 w-full min-w-0 rounded-xl border border-[#102c3d]/15 bg-white px-3 py-3 text-sm leading-6 text-lt-ink outline-none focus:border-[#159b8f] focus:ring-2 focus:ring-[#159b8f]/15";
const control="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-[#102c3d]/15 bg-white px-3 text-sm text-lt-ink outline-none focus:border-[#159b8f] focus:ring-2 focus:ring-[#159b8f]/15";
const split=(v:string)=>[...new Set(v.split(/\n|,/).map(x=>x.trim()).filter(Boolean))].slice(0,12);

export function ProviderCollaborationWorkspace({initialShowcase,initialHandoffs,initialSection="showcase"}:{
 initialShowcase:Showcase;initialHandoffs:HandoffWorkspace;initialSection?:"showcase"|"handoffs"|"resources";
}){
 const [showcase,setShowcase]=useState(initialShowcase);
 const [handoffs,setHandoffs]=useState(initialHandoffs);
 const [section,setSection]=useState<"showcase"|"handoffs"|"resources">(initialSection);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [linkDraft,setLinkDraft]=useState<MarketingLink>({label:"",url:"",type:"brochure"});
 const [handoffNotes,setHandoffNotes]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");

 function createEditor(linkedProgrammeId=""){
  const programme=showcase.programmes.find(item=>item.id===linkedProgrammeId);
  setEditor({
   id:crypto.randomUUID(),expectedRevision:0,linkedProgrammeId,
   content:{...emptyContent,title:programme?.name??"",standardId:programme?.standardId||"ST0118"},
  });setError("");setMessage("");
 }
 function edit(item:ProviderShowcaseEntry){
  setEditor({id:item.id,linkedProgrammeId:item.linkedProgrammeId??"",expectedRevision:item.revision,
    content:structuredClone(item.content)});setError("");setMessage("");
 }
 function update(field:keyof ProviderShowcaseContent,value:ProviderShowcaseContent[typeof field]){
  setEditor(current=>current?{...current,content:{...current.content,[field]:value}}:null);
 }
 async function refresh(){
  setBusy(true);setError("");
  try{
    const [a,b]=await Promise.all([
      fetch("/api/levytate-provider/showcase",{cache:"no-store"}),
      fetch("/api/levytate-provider/handoffs",{cache:"no-store"}),
    ]);
    if(!a.ok||!b.ok)throw Error("Could not refresh provider records.");
    const [s,h]=await Promise.all([a.json(),b.json()]) as [{workspace:Showcase},{workspace:HandoffWorkspace}];
    if(!s.workspace?.provider?.id||s.workspace.provider.id!==showcase.provider.id
      ||h.workspace?.provider?.id!==showcase.provider.id)throw Error("Provider session changed. Sign in again.");
    setShowcase(s.workspace);setHandoffs(h.workspace);
    setMessage("The latest provider records have been loaded.");
  }catch(cause){setError(cause instanceof Error?cause.message:"Could not refresh provider records.");}
  finally{setBusy(false);}
 }
 async function save(status:"draft"|"submitted"){
  if(!editor||busy)return;
  const command:ProviderShowcaseAction={
   id:editor.id,linkedProgrammeId:editor.linkedProgrammeId||null,
   expectedRevision:editor.expectedRevision,status,content:editor.content,
  };
  const parsed=providerShowcaseActionSchema.safeParse(command);
  if(!parsed.success){setError(parsed.error.issues[0]?.message??"Check the programme details.");return;}
  setBusy(true);setError("");setMessage("");
  try{
    const response=await fetch("/api/levytate-provider/showcase",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(command),
    });
    const result=await response.json().catch(()=>null) as {ok?:boolean;entry?:ProviderShowcaseEntry;message?:string}|null;
    if(!response.ok||!result?.ok||!result.entry)throw Error(result?.message??"Programme update could not be confirmed.");
    const saved=result.entry;
    setShowcase(current=>({...current,entries:[saved,...current.entries.filter(item=>item.id!==saved.id)]}));
    setEditor(null);setMessage(status==="submitted"
      ?"Programme details submitted for review. The verified catalogue is not changed automatically."
      :"Programme draft saved securely.");
  }catch(cause){setError(cause instanceof Error?cause.message:"Programme update could not be confirmed. Use Refresh to check before retrying.");}
  finally{setBusy(false);}
 }
 async function respond(item:ProviderHandoffItem,decision:ProviderHandoffAction["decision"]){
  if(busy)return;
  const note=(handoffNotes[item.learnerRecordId]??"").trim();
  const command:ProviderHandoffAction={
    organisationId:item.organisationId,learnerRecordId:item.learnerRecordId,
    applicationId:item.applicationId,expectedRevision:item.revision,decision,note,
  };
  const parsed=providerHandoffActionSchema.safeParse(command);
  if(!parsed.success){setError(parsed.error.issues[0]?.message??"Provide a clear response.");return;}
  setBusy(true);setError("");setMessage("");
  try{
    const response=await fetch("/api/levytate-provider/handoffs",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(command),
    });
    const result=await response.json().catch(()=>null) as {ok?:boolean;handoff?:ProviderHandoffItem;message?:string}|null;
    if(!response.ok||!result?.ok||!result.handoff)throw Error(result?.message??"Handoff response could not be confirmed.");
    const saved=result.handoff;
    setHandoffs(current=>({...current,handoffs:current.handoffs.map(row=>row.learnerRecordId===saved.learnerRecordId&&row.organisationId===saved.organisationId?saved:row)}));
    setHandoffNotes(current=>({...current,[saved.learnerRecordId]:""}));
    setMessage("Provider response recorded. The employer retains control of enrolment and funding approval.");
  }catch(cause){setError(cause instanceof Error?cause.message:"Could not confirm the response. Refresh saved state before retrying.");}
  finally{setBusy(false);}
 }

 const counts={showcase:showcase.entries.length,resources:showcase.entries.reduce((total,item)=>total+item.content.marketingLinks.length,0),handoffs:handoffs.handoffs.length};
 return <main data-testid="provider-collaboration-workspace" className="lt-design min-h-screen bg-lt-canvas text-lt-ink">
  <header className="lt-topbar">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
      <LevyTateLogo className="[--levytate-logo-size:2.35rem]"/>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/levytate/provider" className="min-h-10 rounded-full px-4 py-2 text-xs font-semibold text-lt-secondary hover:bg-white">Overview</Link>
        <Link href="/levytate/provider/delivery" className="min-h-10 rounded-full px-4 py-2 text-xs font-semibold text-lt-secondary hover:bg-white">Delivery updates</Link>
        <span className="rounded-full bg-[#eaf5f1] px-3 py-2 text-xs font-semibold text-lt-accent">Programmes &amp; referrals</span>
        <form action="/api/levytate-provider/logout" method="post"><button type="submit" className="min-h-10 rounded-full border border-lt-border px-3 text-xs font-semibold">Sign out</button></form>
      </div>
    </div>
  </header>
  <div className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
    <div className="lt-hero p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#b8e1d3]">Provider Partner · {showcase.provider.name}</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">A connected provider workspace</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-white/75">Show employers how programmes solve business problems, provide links to useful material, and acknowledge learner handoffs. Everything is scoped to your provider and shared employer relationship.</p>
      <div className="mt-5 flex flex-wrap items-center gap-2"><ShieldCheck size={16} className="text-[#b8e1d3]"/><span className="text-xs font-semibold text-white/75">{showcase.provider.memberRole} · Employer-reviewed evidence · Fictional demonstration</span></div>
    </div>
    <nav aria-label="Provider collaboration sections" className="flex flex-wrap gap-2">
      {([["showcase","Programmes & marketing"],["resources","Resource library"],["handoffs","Onboarding handoffs"]] as const).map(([key,label])=>
        <button key={key} type="button" onClick={()=>{setSection(key);setEditor(null);setError("");setMessage("");}}
          aria-pressed={section===key}
          className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${section===key?"bg-[#102c3d] text-white":"border border-lt-border bg-white text-lt-secondary"}`}>
          {label}<span className="ml-2 opacity-60">{counts[key]}</span>
        </button>)}
      <button type="button" onClick={()=>void refresh()} disabled={busy} aria-label="Refresh provider collaboration"
        className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-xl border border-lt-border bg-white px-3 text-xs font-semibold disabled:opacity-50"><RefreshCw size={15}/>Refresh</button>
    </nav>
    {error?<p role="alert" className="rounded-xl border border-[#ca6576]/20 bg-[#fff4f5] p-4 text-sm text-[#a43a52]">{error}</p>:null}
    {message?<p role="status" className="rounded-xl bg-[#eaf5f1] p-4 text-sm font-medium text-lt-accent">{message}</p>:null}

    {section==="showcase"?<>
      <section className="lt-panel p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-xl font-semibold">Programme showcase</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-lt-muted">Describe who each apprenticeship is for, the skills and outcomes, delivery model, learner support and employer commitment. Add hosted brochures, videos, case studies and course guides.</p></div>
          {showcase.canEdit&&!editor?<button type="button" onClick={()=>createEditor()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#102c3d] px-4 text-sm font-semibold text-white"><Plus size={16}/>Add programme</button>:null}
        </div>
        <p className="mt-3 text-xs leading-5 text-lt-muted">Provider-created information is not automatically verified or published into the employer&apos;s approved marketplace. Submission creates a reviewable proposal, keeping official standards and funding information controlled.</p>

        {editor?<form onSubmit={(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();void save("submitted");}} className="mt-6 grid gap-5 border-t border-lt-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{editor.expectedRevision?"Edit provider programme":"New provider programme"}</h3>
            <button type="button" onClick={()=>setEditor(null)} className="text-sm font-semibold text-lt-accent">Close editor</button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">Existing programme (optional)
              <select className={control} value={editor.linkedProgrammeId} onChange={e=>{
                const linked=showcase.programmes.find(p=>p.id===e.target.value);
                setEditor(cur=>cur?{...cur,linkedProgrammeId:e.target.value,content:linked?{...cur.content,title:linked.name,standardId:linked.standardId}:cur.content}:null);
              }}>
                <option value="">Propose a new programme</option>{showcase.programmes.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Apprenticeship standard ID
              <input className={control} required value={editor.content.standardId} onChange={e=>update("standardId",e.target.value.toUpperCase())} placeholder="ST0118"/>
              <span className="mt-1 block text-xs font-normal text-lt-muted">Must be a published standard with a valid funding band. No provider can change Skills England funding data.</span>
            </label>
            <label className="text-sm font-semibold sm:col-span-2">Programme name
              <input className={control} required maxLength={160} value={editor.content.title} onChange={e=>update("title",e.target.value)} placeholder="Data Analyst Apprenticeship"/>
            </label>
            <label className="text-sm font-semibold sm:col-span-2">What is the programme and why should an employer choose it?
              <textarea className={textArea} required minLength={30} maxLength={1800} rows={4} value={editor.content.overview} onChange={e=>update("overview",e.target.value)} placeholder="Business problems addressed, practical application and what makes your delivery distinctive."/>
            </label>
            {([["targetRoles","Suitable learner roles / departments"],["keyOutcomes","Business outcomes & skills developed"],["deliveryModels","Delivery formats"],["regions","Locations / delivery coverage"]] as const).map(([key,label])=>
              <label key={key} className="text-sm font-semibold">{label}
                <textarea className={textArea} rows={2} value={editor.content[key].join(", ")}
                  onChange={e=>update(key,split(e.target.value))} placeholder={key==="deliveryModels"?"Online, blended, face-to-face":"Separate entries with commas"}/>
              </label>)}
            <label className="text-sm font-semibold">Training duration (months)
              <input type="number" className={control} min={1} max={72} value={editor.content.trainingMonths} onChange={e=>update("trainingMonths",Number(e.target.value))}/>
            </label>
            {([["startOptions","Start dates / cohort options"],["cohortCapacity","Typical cohort capacity"],["learnerSupport","Learner coaching, welfare and accessibility"],["employerSupport","Employer reporting, reviews and account management"],["assessmentApproach","Assessment and project approach"],["workplaceCommitment","What the employer needs to provide"],["qualityEvidence","Evidence of quality, outcomes or accreditations"],["priceNotes","Negotiated price context (not the government funding band)"]] as const).map(([key,label])=>
              <label key={key} className="text-sm font-semibold">{label}
                <textarea className={textArea} rows={2} maxLength={key==="learnerSupport"||key==="employerSupport"?1000:700}
                  value={editor.content[key]} onChange={e=>update(key,e.target.value)}/>
              </label>)}
          </div>
          <section className="rounded-xl border border-lt-border bg-[#f7faf8] p-4">
            <div className="flex items-center gap-2"><FileText size={17} className="text-lt-accent"/><h4 className="text-sm font-semibold">Brochures, case studies & marketing resources</h4></div>
            <p className="mt-2 text-xs leading-5 text-lt-muted">Link to documents and videos hosted by your provider. Direct file uploads will require private storage, approval and content checks before production rollout.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1.3fr_1fr_auto]">
              <label className="text-xs font-semibold">Label<input className={control} value={linkDraft.label} maxLength={90} onChange={e=>setLinkDraft(x=>({...x,label:e.target.value}))} placeholder="Course brochure"/></label>
              <label className="text-xs font-semibold">HTTPS link<input className={control} value={linkDraft.url} onChange={e=>setLinkDraft(x=>({...x,url:e.target.value}))} placeholder="https://provider.co.uk/guide.pdf"/></label>
              <label className="text-xs font-semibold">Type<select className={control} value={linkDraft.type} onChange={e=>setLinkDraft(x=>({...x,type:e.target.value as MarketingLink["type"]}))}>
                {(["brochure","course_guide","case_study","video","presentation","website","other"] as const).map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
              </select></label>
              <button type="button" onClick={()=>{
                if(!linkDraft.url.startsWith("https://")||linkDraft.label.trim().length<2){setError("Give the resource a label and valid HTTPS URL.");return;}
                setEditor(current=>current?{...current,content:{...current.content,marketingLinks:[...current.content.marketingLinks,linkDraft]}}:null);
                setLinkDraft({label:"",url:"",type:"brochure"});setError("");
              }} disabled={editor.content.marketingLinks.length>=12} className="self-end min-h-11 rounded-xl bg-[#102c3d] px-3 text-xs font-semibold text-white disabled:opacity-50">Add link</button>
            </div>
            <div className="mt-4 grid gap-2">{editor.content.marketingLinks.map((item,i)=>
              <div key={i} className="flex items-center justify-between gap-3 rounded-lg bg-white p-3 text-xs">
                <a href={item.url} rel="noopener noreferrer" target="_blank" className="min-w-0 truncate font-semibold text-lt-accent">{item.label} · {item.type.replaceAll("_"," ")} <ExternalLink size={12} className="inline"/></a>
                <button type="button" className="font-semibold text-[#9d344b]" onClick={()=>setEditor(current=>current?{...current,content:{...current.content,marketingLinks:current.content.marketingLinks.filter((_,j)=>i!==j)}}:null)}>Remove</button>
              </div>)}
            </div>
          </section>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-[#102c3d] px-5 text-sm font-semibold text-white disabled:opacity-50">Submit for review</button>
            <button type="button" onClick={()=>void save("draft")} disabled={busy} className="min-h-11 rounded-xl border border-lt-border bg-white px-5 text-sm font-semibold disabled:opacity-50">Save draft</button>
          </div>
        </form>:<div className="mt-5 grid gap-3 lg:grid-cols-2">
          {showcase.entries.map(item=>
            <article key={item.id} className="rounded-xl border border-lt-border bg-white p-5">
              <div className="flex flex-wrap items-center gap-2"><BookOpen size={17} className="text-lt-accent"/><span className="text-xs font-bold uppercase tracking-[0.1em] text-lt-accent">{item.status==="draft"?"Draft":"Submitted · awaiting catalogue review"}</span></div>
              <h3 className="mt-3 text-lg font-semibold">{item.content.title}</h3>
              <p className="mt-2 text-sm leading-6 text-lt-muted">{item.content.overview}</p>
              <p className="mt-3 text-xs text-lt-muted">{item.content.standardId} · {item.content.trainingMonths} training months · {item.content.marketingLinks.length} marketing resources</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {showcase.canEdit?<button type="button" onClick={()=>edit(item)} className="min-h-10 rounded-lg bg-[#102c3d] px-4 text-xs font-semibold text-white">Edit details</button>:null}
                {item.content.marketingLinks.slice(0,2).map(link=><a key={link.url} href={link.url} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-lt-accent">{link.label}<ExternalLink size={12}/></a>)}
              </div>
            </article>)}
          {!showcase.entries.length?<div className="rounded-xl border border-dashed border-lt-border p-6 text-sm text-lt-muted">No provider-managed programmes have been submitted yet. Add one to show delivery value, employer outcomes and materials.</div>:null}
        </div>}
      </section>
    </>:section==="resources"?<section className="lt-panel p-5 sm:p-7" aria-labelledby="provider-resource-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="provider-resource-heading" className="text-xl font-semibold">Resource library</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-lt-muted">One place for your programme brochures, guides, case studies, videos and presentations. Resources remain attached to the programme they support, so employers can make an informed choice.</p>
        </div>
        {showcase.canEdit?<button type="button" onClick={()=>{setSection("showcase");createEditor();}} className="min-h-11 rounded-xl bg-[#102c3d] px-4 text-xs font-semibold text-white">Add a programme</button>:null}
      </div>
      <p className="mt-3 text-xs leading-5 text-lt-muted">For this protected demo, add HTTPS links to resources hosted by your provider. Secure direct uploads require a private storage and moderation release before they can be offered.</p>
      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {showcase.entries.flatMap(entry=>entry.content.marketingLinks.map((resource,index)=>({entry,resource,index}))).map(({entry,resource,index})=>
          <article key={entry.id+"-"+index} className="flex min-w-0 flex-col justify-between rounded-xl border border-lt-border bg-white p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-lt-accent"><FileText size={16}/>{resource.type.replaceAll("_"," ")}</span>
                <span className="rounded-full bg-[#f1f4f5] px-2.5 py-1 text-[11px] font-semibold text-lt-secondary">{entry.status==="submitted"?"Submitted for review":"Draft"}</span>
              </div>
              <h3 className="mt-3 break-words text-base font-semibold">{resource.label}</h3>
              <p className="mt-1 break-words text-xs leading-5 text-lt-muted">{entry.content.title} · {entry.content.standardId}</p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <a href={resource.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-lt-accent">Open resource <ExternalLink size={14}/></a>
              {showcase.canEdit?<button type="button" onClick={()=>{setSection("showcase");edit(entry);}} className="min-h-10 text-xs font-semibold text-lt-secondary">Manage programme</button>:null}
            </div>
          </article>)}
        {!counts.resources?<p className="rounded-xl border border-dashed border-lt-border p-5 text-sm leading-6 text-lt-muted md:col-span-2">No resources have been added yet. Open a programme and link its brochure, case study, video or course guide to make it available for review.</p>:null}
      </div>
    </section>:<>
      <section className="lt-panel p-5 sm:p-7">
        <div className="flex items-center gap-2"><ClipboardCheck size={21} className="text-lt-accent"/><h2 className="text-xl font-semibold">Employer-approved onboarding handoffs</h2></div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-lt-muted">Acknowledge that your provider is ready to progress the employer-approved apprenticeship. You can request more information or decline with a reason. This does not enrol the learner, approve funding or replace the employer&apos;s compliance checks.</p>
        <div className="mt-5 grid gap-4">{handoffs.handoffs.map(item=><article key={item.organisationId+item.learnerRecordId} data-testid="provider-handoff-card" className="rounded-xl border border-lt-border bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-semibold">{item.learnerName}</h3><p className="mt-1 text-xs text-lt-muted">{item.employerName} · {item.programmeName}{item.expectedStartDate?" · planned start "+item.expectedStartDate:""}</p></div>
            <span className="rounded-lg bg-[#eef7f3] px-3 py-2 text-xs font-semibold text-lt-accent">{item.decision?providerHandoffDecisionLabel[item.decision]:"Awaiting provider"}</span>
          </div>
          {item.note?<p className="mt-3 text-xs leading-5 text-lt-muted">Latest provider response: {item.note}</p>:null}
          <label className="mt-4 block text-xs font-semibold">Delivery confirmation or information needed
            <textarea value={handoffNotes[item.learnerRecordId]??""} rows={3} minLength={12} maxLength={1200}
              onChange={e=>setHandoffNotes(v=>({...v,[item.learnerRecordId]:e.target.value}))}
              className={textArea} placeholder="Confirm readiness, required learner information or why this handoff cannot proceed."/>
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {([["accepted_for_onboarding","Accept for onboarding"],["more_information_required","Request information"],["declined","Unable to proceed"]] as const).map(([decision,label])=>
              <button type="button" key={decision} disabled={busy} onClick={()=>void respond(item,decision)}
                className={`min-h-11 rounded-xl px-4 text-xs font-semibold disabled:opacity-50 ${decision==="accepted_for_onboarding"?"bg-[#102c3d] text-white":"border border-lt-border bg-white text-lt-secondary"}`}>{label}</button>)}
          </div>
        </article>)}
        {!handoffs.handoffs.length?<p className="rounded-xl border border-dashed border-lt-border p-5 text-sm text-lt-muted">No active employer-approved pre-enrolment referrals have been assigned to this provider.</p>:null}
        </div>
      </section>
    </>}
  </div>
 </main>;
}
