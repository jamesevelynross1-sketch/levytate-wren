"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, BookOpen, ClipboardCheck, ExternalLink, FileText, Plus, RefreshCw } from "lucide-react";
import { ProviderAppShell } from "@/components/levytate-provider/ProviderAppShell";
import {
  providerHandoffActionSchema,providerHandoffDecisionLabel,providerShowcaseActionSchema,providerMarketingLinkSchema,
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
type ListKey="targetRoles"|"keyOutcomes"|"deliveryModels"|"regions";
const listKeys:ListKey[]=["targetRoles","keyOutcomes","deliveryModels","regions"];
const toListDrafts=(content:ProviderShowcaseContent)=>({
 targetRoles:content.targetRoles.join(", "),
 keyOutcomes:content.keyOutcomes.join(", "),
 deliveryModels:content.deliveryModels.join(", "),
 regions:content.regions.join(", "),
});

const emptyContent:ProviderShowcaseContent={
 title:"",standardId:"",overview:"",targetRoles:[],keyOutcomes:[],
 deliveryModels:[],regions:[],trainingMonths:24,startOptions:"",cohortCapacity:"",
 learnerSupport:"",employerSupport:"",assessmentApproach:"",
 workplaceCommitment:"",qualityEvidence:"",priceNotes:"",marketingLinks:[],
};
const textArea="lt-provider__input min-h-24 leading-6";
const control="lt-provider__input";
const split=(v:string)=>[...new Set(v.split(/\n|,/).map(x=>x.trim()).filter(Boolean))].slice(0,12);

export function ProviderCollaborationWorkspace({initialShowcase,initialHandoffs,initialSection="showcase"}:{
 initialShowcase:Showcase;initialHandoffs:HandoffWorkspace;initialSection?:"showcase"|"handoffs"|"resources";
}){
 const [showcase,setShowcase]=useState(initialShowcase);
 const [handoffs,setHandoffs]=useState(initialHandoffs);
 const [section,setSection]=useState<"showcase"|"handoffs"|"resources">(initialSection);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [listDrafts,setListDrafts]=useState(()=>toListDrafts(emptyContent));
 const [linkDraft,setLinkDraft]=useState<MarketingLink>({label:"",url:"",type:"brochure"});
 const [resourceProgramme,setResourceProgramme]=useState(initialShowcase.entries[0]?.id??"");
 const [openResources,setOpenResources]=useState(false);
 const [handoffDecisions,setHandoffDecisions]=useState<Record<string,ProviderHandoffAction["decision"]>>({});
 const [handoffNotes,setHandoffNotes]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");

 function createEditor(linkedProgrammeId=""){
  const programme=showcase.programmes.find(item=>item.id===linkedProgrammeId);
  setOpenResources(false);
  setListDrafts(toListDrafts(emptyContent));
  setEditor({
   id:crypto.randomUUID(),expectedRevision:0,linkedProgrammeId,
   content:{...emptyContent,title:programme?.name??"",standardId:programme?.standardId??""},
  });setError("");setMessage("");
 }
 function edit(item:ProviderShowcaseEntry,resources=false){
  setOpenResources(resources);
  setListDrafts(toListDrafts(item.content));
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
   expectedRevision:editor.expectedRevision,status,
   content:{...editor.content,...Object.fromEntries(listKeys.map(key=>[key,split(listDrafts[key])]))},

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
    setEditor(null);setResourceProgramme(saved.id);setMessage(status==="submitted"
      ?"Programme details submitted for review. The verified catalogue is not changed automatically."
      :"Programme draft saved securely.");
  }catch(cause){setError(cause instanceof Error?cause.message:"Programme update could not be confirmed. Use Refresh to check before retrying.");}
  finally{setBusy(false);}
 }
 async function respond(item:ProviderHandoffItem,decision:ProviderHandoffAction["decision"]){
  if(busy)return;
  const key=item.organisationId+":"+item.learnerRecordId;
  const note=(handoffNotes[key]??"").trim();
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
    setHandoffNotes(current=>({...current,[key]:""}));
    setMessage("Provider response recorded. The employer retains control of enrolment and funding approval.");
  }catch(cause){setError(cause instanceof Error?cause.message:"Could not confirm the response. Refresh saved state before retrying.");}
  finally{setBusy(false);}
 }

 const counts={
  showcase:showcase.entries.length,
  resources:showcase.entries.reduce((total,item)=>total+item.content.marketingLinks.length,0),
  handoffs:handoffs.handoffs.length,
 };
 const view={
  showcase:{active:"programmes" as const,title:"Programmes",description:"Keep your apprenticeship offer clear, current and easy for employers to compare."},
  handoffs:{active:"applications" as const,title:"Applications",description:"Respond to employer-approved referrals with one clear decision."},
  resources:{active:"resources" as const,title:"Resources",description:"Your brochures, course guides, case studies and videos — organised by programme."},
 }[section];
 return <ProviderAppShell
   testId="provider-collaboration-workspace"
   providerName={showcase.provider.name}
   memberRole={showcase.provider.memberRole}
   active={view.active}
   title={view.title}
   description={view.description}
   actions={<button type="button" onClick={()=>void refresh()} disabled={busy} className="lt-provider__secondary"><RefreshCw size={15} aria-hidden="true"/> Refresh</button>}
 >
   <div className="space-y-4">
     {error?<p role="alert" className="lt-provider__note" data-kind="error">{error}</p>:null}
     {message?<p role="status" className="lt-provider__note" data-kind="success">{message}</p>:null}

     {section==="showcase"?<>
      <section className="lt-provider__card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-base font-semibold">Your programmes <span className="ml-1 text-sm font-medium text-lt-muted">({counts.showcase})</span></h2>
            <p className="mt-1 text-xs leading-5 text-lt-muted">Create and submit programme information for review before it appears in employer listings.</p></div>
          {showcase.canEdit&&!editor?<button type="button" onClick={()=>createEditor()} className="lt-provider__primary"><Plus size={16} aria-hidden="true"/> Add programme</button>:null}
        </div>

        {editor?<form onSubmit={(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();void save("submitted");}} className="mt-5 grid gap-5 border-t border-lt-border pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="text-base font-semibold">{editor.expectedRevision?"Edit programme":"New programme"}</h3>
              <p className="mt-1 text-xs text-lt-muted">Start with the essentials. Add delivery details and resources below.</p></div>
            <button type="button" onClick={()=>setEditor(null)} className="lt-provider__secondary">Cancel</button>
          </div>
          <div className="lt-form-grid grid gap-4 sm:grid-cols-2">
            <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Existing programme (optional)</span>
              <select className={control} value={editor.linkedProgrammeId} onChange={e=>{
                const linked=showcase.programmes.find(p=>p.id===e.target.value);
                setEditor(cur=>cur?{...cur,linkedProgrammeId:e.target.value,content:linked?{...cur.content,title:linked.name,standardId:linked.standardId}:cur.content}:null);
              }}>
                <option value="">Propose a new programme</option>{showcase.programmes.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Apprenticeship standard ID</span>
              <input className={control} required readOnly={Boolean(editor.linkedProgrammeId)} value={editor.content.standardId} onChange={e=>update("standardId",e.target.value.toUpperCase())} placeholder="ST0118"/>
              <span className="lt-field-hint text-xs font-normal text-lt-muted">Must be a published standard with a valid funding band. No provider can change Skills England funding data.</span>
            </label>
            <label className="lt-form-field lt-provider__field sm:col-span-2"><span className="lt-field-label">Programme name</span>
              <input className={control} required maxLength={160} value={editor.content.title} onChange={e=>update("title",e.target.value)} placeholder="Data Analyst Apprenticeship"/>
            </label>
            <label className="lt-form-field lt-provider__field sm:col-span-2"><span className="lt-field-label">Programme overview</span>
              <textarea className={textArea} required minLength={30} maxLength={1800} rows={4} value={editor.content.overview} onChange={e=>update("overview",e.target.value)} placeholder="Business problems addressed, practical application and what makes your delivery distinctive."/>
            </label>
            <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Training duration (months)</span>
              <input type="number" className={control} min={1} max={72} value={editor.content.trainingMonths} onChange={e=>update("trainingMonths",Number(e.target.value))}/>
            </label>
            <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Starts / cohort availability</span>
              <input className={control} maxLength={300} value={editor.content.startOptions} onChange={e=>update("startOptions",e.target.value)} placeholder="e.g. monthly enrolments"/>
            </label>
          </div>
          <details className="lt-provider__disclosure" key={editor.id+"-delivery"}>
            <summary><span className="min-w-0">Delivery, outcomes &amp; support</span><span className="ml-auto hidden text-xs font-normal text-lt-muted sm:block">Make your offer stand out</span></summary>
            <div className="lt-form-grid lt-provider__disclosure-body grid gap-4 sm:grid-cols-2">
              {([["targetRoles","Suitable roles and departments"],["keyOutcomes","Skills and business outcomes"],["deliveryModels","Delivery formats"],["regions","Delivery regions"]] as const).map(([key,label])=>
                <label key={key} className="lt-form-field lt-provider__field"><span className="lt-field-label">{label}</span>
                  <textarea className={textArea} rows={2} value={listDrafts[key]}
                    onChange={e=>setListDrafts(current=>({...current,[key]:e.target.value}))} placeholder={key==="deliveryModels"?"Online, blended, face-to-face":"Separate entries with commas"}/>
                </label>)}
              {([["cohortCapacity","Typical cohort capacity"],["learnerSupport","Learner support and accessibility"],["employerSupport","Employer reviews and support"],["assessmentApproach","Assessment and project approach"],["workplaceCommitment","Employer requirements"],["qualityEvidence","Quality and outcome evidence"],["priceNotes","Commercial notes (not official funding)"]] as const).map(([key,label])=>
                <label key={key} className="lt-form-field lt-provider__field"><span className="lt-field-label">{label}</span>
                  <textarea className={textArea} rows={2} maxLength={key==="learnerSupport"||key==="employerSupport"?1000:700}
                    value={editor.content[key]} onChange={e=>update(key,e.target.value)}/>
                </label>)}
            </div>
          </details>
          <details className="lt-provider__disclosure" key={editor.id+"-resources"} open={openResources} onToggle={event=>setOpenResources(event.currentTarget.open)}>
            <summary><span className="min-w-0">Brochures &amp; resources</span><span className="ml-auto shrink-0 text-xs font-normal text-lt-muted">{editor.content.marketingLinks.length} linked</span></summary>
            <div className="lt-provider__disclosure-body">
<p className="lt-provider__section-help">Link to brochures, case studies and videos hosted by your provider. Direct file uploads are not yet available.</p>
            <div className="lt-provider__resource-editor mt-4 grid items-end gap-4 sm:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto]">
              <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Name</span><input className={control} value={linkDraft.label} maxLength={90} onChange={e=>setLinkDraft(x=>({...x,label:e.target.value}))} placeholder="Course brochure"/></label>
              <label className="lt-form-field lt-provider__field"><span className="lt-field-label">HTTPS link</span><input className={control} value={linkDraft.url} onChange={e=>setLinkDraft(x=>({...x,url:e.target.value}))} placeholder="https://provider.co.uk/guide.pdf"/></label>
              <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Type</span><select className={control} value={linkDraft.type} onChange={e=>setLinkDraft(x=>({...x,type:e.target.value as MarketingLink["type"]}))}>
                {(["brochure","course_guide","case_study","video","presentation","website","other"] as const).map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
              </select></label>
              <button type="button" onClick={()=>{
                if(!providerMarketingLinkSchema.safeParse(linkDraft).success){setError("Enter a descriptive resource name and valid public HTTPS URL.");return;}
                setEditor(current=>current?{...current,content:{...current.content,marketingLinks:[...current.content.marketingLinks,linkDraft]}}:null);
                setLinkDraft({label:"",url:"",type:"brochure"});setError("");
              }} disabled={editor.content.marketingLinks.length>=12} className="lt-provider__primary min-w-0 self-end">Add link</button>
            </div>
            <div className="mt-4 grid gap-2">{editor.content.marketingLinks.map((item,i)=>
              <div key={i} className="flex items-center justify-between gap-3 rounded-lg bg-white p-3 text-xs">
                <a href={item.url} rel="noopener noreferrer" target="_blank" className="min-w-0 truncate font-semibold text-lt-accent">{item.label} · {item.type.replaceAll("_"," ")} <ExternalLink size={12} className="inline"/></a>
                <button type="button" className="min-h-11 shrink-0 px-1 font-semibold text-[#9d344b]" onClick={()=>setEditor(current=>current?{...current,content:{...current.content,marketingLinks:current.content.marketingLinks.filter((_,j)=>i!==j)}}:null)}>Remove</button>
              </div>)}
            </div>
            </div>
          </details>
          <div className="flex flex-wrap items-center gap-3 border-t border-lt-border pt-4">
            <button type="submit" disabled={busy} className="lt-provider__primary">Submit for review <ArrowRight size={15}/></button>
            <button type="button" onClick={()=>void save("draft")} disabled={busy} className="lt-provider__secondary">Save draft</button>
            <p className="w-full text-xs text-lt-muted">Submitted details are reviewed by LevyTate. Your edits never change official standards or levy funding.</p>
          </div>
        </form>:<div className="mt-5 grid gap-3 md:grid-cols-2">
          {showcase.entries.map(item=>
            <article key={item.id} className="flex min-w-0 flex-col rounded-xl border border-lt-border bg-white p-5">
              <div className="flex items-center gap-2"><BookOpen size={17} className="text-lt-accent"/><span className="lt-provider__status">{item.status==="draft"?"Draft":"Submitted for review"}</span></div>
              <h3 className="mt-3 text-lg font-semibold">{item.content.title}</h3>
              <p className="mt-2 text-sm leading-6 text-lt-muted">{item.content.overview}</p>
              <p className="mt-3 text-xs text-lt-muted">{item.content.standardId} · {item.content.trainingMonths} training months · {item.content.marketingLinks.length} marketing resources</p>
              <div className="mt-auto flex flex-wrap items-center gap-3 pt-5">
                {showcase.canEdit?<button type="button" onClick={()=>edit(item)} className="lt-provider__secondary">Edit programme <ArrowRight size={14}/></button>:null}
                {item.content.marketingLinks.slice(0,2).map(link=><a key={link.url} href={link.url} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-lt-accent">{link.label}<ExternalLink size={12}/></a>)}
              </div>
            </article>)}
          {!showcase.entries.length?<div className="rounded-xl border border-dashed border-lt-border p-6 text-sm text-lt-muted">No provider-managed programmes have been submitted yet. Add one to show delivery value, employer outcomes and materials.</div>:null}
        </div>}
      </section>
    </>:section==="resources"?<section className="lt-provider__card p-4 sm:p-6" aria-labelledby="provider-resource-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="provider-resource-heading" className="text-base font-semibold">Linked resources ({counts.resources})</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-lt-muted">Files and videos stay linked to the programmes they support.</p>
        </div>
        {showcase.canEdit?<div className="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end lg:max-w-lg">
          <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Programme</span>
            <select className={control} value={resourceProgramme} onChange={e=>setResourceProgramme(e.target.value)}>
              <option value="">Choose a programme</option>
              {showcase.entries.map(item=><option key={item.id} value={item.id}>{item.content.title}</option>)}
            </select>
          </label>
          <button type="button" disabled={!showcase.entries.some(item=>item.id===resourceProgramme)} onClick={()=>{
            const item=showcase.entries.find(item=>item.id===resourceProgramme);
            if(item){setSection("showcase");edit(item,true);}
          }} className="lt-provider__primary"><Plus size={15}/> Add resource</button>
        </div>:null}
      </div>
      <p className="mt-3 text-xs leading-5 text-lt-muted">Secure hosted HTTPS links only. Direct uploads will be enabled separately when private storage is ready.</p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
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
      <section className="lt-provider__card p-4 sm:p-6">
        <div className="flex items-center gap-2"><ClipboardCheck size={19} className="text-lt-accent"/><h2 className="text-base font-semibold">Onboarding decisions ({counts.handoffs})</h2></div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-lt-muted">Review the referral, choose a decision and provide a reason. This does not enrol the learner or approve funding.</p>
        <div className="mt-5 grid gap-3">{handoffs.handoffs.map(item=><article key={item.organisationId+item.learnerRecordId} data-testid="provider-handoff-card" className="rounded-xl border border-lt-border bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-semibold">{item.learnerName}</h3><p className="mt-1 text-xs text-lt-muted">{item.employerName} · {item.programmeName}{item.expectedStartDate?" · planned start "+item.expectedStartDate:""}</p></div>
            <span className="lt-provider__status">{item.decision?providerHandoffDecisionLabel[item.decision]:"Awaiting your response"}</span>
          </div>
          {item.note?<p className="mt-3 text-xs leading-5 text-lt-muted">Latest provider response: {item.note}</p>:null}
          <div className="mt-4 grid min-w-0 gap-4">
            <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Decision</span>
              <select className={control} value={handoffDecisions[item.organisationId+":"+item.learnerRecordId]??item.decision??"accepted_for_onboarding"}
                onChange={e=>setHandoffDecisions(prev=>({...prev,[item.organisationId+":"+item.learnerRecordId]:e.target.value as ProviderHandoffAction["decision"]}))}>
                <option value="accepted_for_onboarding">Accept for onboarding</option>
                <option value="more_information_required">Request information</option>
                <option value="declined">Unable to proceed</option>
              </select>
            </label>
            <label className="lt-form-field lt-provider__field"><span className="lt-field-label">Reason / next step</span>
              <textarea value={handoffNotes[item.organisationId+":"+item.learnerRecordId]??""} rows={2} minLength={12} maxLength={1200}
                onChange={e=>setHandoffNotes(v=>({...v,[item.organisationId+":"+item.learnerRecordId]:e.target.value}))}
                className={textArea} placeholder="What happens next? At least 12 characters."/>
            </label>
            <button type="button" disabled={busy||(handoffNotes[item.organisationId+":"+item.learnerRecordId]??"").trim().length<12}
              onClick={()=>void respond(item,handoffDecisions[item.organisationId+":"+item.learnerRecordId]??item.decision??"accepted_for_onboarding")}
              className="lt-provider__primary w-full justify-self-start sm:w-auto">Send response <ArrowRight size={15}/></button>
          </div>
        </article>)}
        {!handoffs.handoffs.length?<p className="lt-provider__empty text-sm">No new onboarding referrals are waiting for this provider.</p>:null}
        </div>
      </section>
    </>}
  </div>
 </ProviderAppShell>;
}
