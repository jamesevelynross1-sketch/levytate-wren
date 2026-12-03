"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ClipboardList, FileText, RefreshCw, UsersRound } from "lucide-react";
import { ProviderAppShell } from "@/components/levytate-provider/ProviderAppShell";
import type { ProviderDeliverySubmission, ProviderDeliveryWorkspace as Workspace } from "@/lib/levytate/provider-delivery";

export function ProviderDeliveryWorkspace({initialWorkspace,collaborationAvailable=false}:{
  initialWorkspace:Workspace;opportunitiesAvailable:boolean;collaborationAvailable?:boolean;
}){
  const [workspace,setWorkspace]=useState(initialWorkspace);
  const [employerId,setEmployerId]=useState(initialWorkspace.employers[0]?.id??"");
  const [kind,setKind]=useState<"learner_progress"|"programme_note">("learner_progress");
  const [targetId,setTargetId]=useState(initialWorkspace.employers[0]?.learners[0]?.id??"");
  const [reportDate,setReportDate]=useState(()=>new Date().toISOString().slice(0,10));
  const [percentage,setPercentage]=useState("0");
  const [summary,setSummary]=useState("");
  const [nextReviewDate,setNextReviewDate]=useState("");
  const [capacityStatus,setCapacityStatus]=useState<"available"|"limited"|"unavailable"|"unknown">("unknown");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [retained,setRetained]=useState<ProviderDeliverySubmission|null>(null);
  const employer=workspace.employers.find(item=>item.id===employerId);
  const options=useMemo(()=>kind==="learner_progress"
    ? (employer?.learners??[]).map(item=>({id:item.id,label:`${item.name} · ${item.programmeName}`}))
    : (employer?.programmes??[]).map(item=>({id:item.id,label:item.name})),[employer,kind]);
  const recent=employer?.updates??[];

  async function refresh(){
    const response=await fetch("/api/levytate-provider/delivery",{cache:"no-store"});
    if(!response.ok)throw Error("Workspace unavailable");
    const body=await response.json() as {workspace:Workspace};
    setWorkspace(body.workspace);
    return body.workspace;
  }
  async function submit(update:ProviderDeliverySubmission){
    setBusy(true);setError("");setMessage("");
    try{
      const response=await fetch("/api/levytate-provider/delivery",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(update),
      });
      const body=await response.json() as {message?:string};
      if(!response.ok)throw Error(body.message||"Your update could not be confirmed.");
      setRetained(null);setSummary("");setNextReviewDate("");setPercentage("0");
      setMessage("Update submitted for employer review. It has not changed the learner or programme record.");
      try { await refresh(); } catch { setError("Submission saved, but the list could not refresh. Reload to see the latest status."); }
    }catch(ex){
      setError(ex instanceof Error ? ex.message : "Could not confirm this update.");
    }finally{setBusy(false);}
  }
  function handleSubmit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!employer||!targetId||!summary.trim()||busy)return;
    const base={organisationId:employer.id,targetId,idempotencyKey:crypto.randomUUID()};
    const update:ProviderDeliverySubmission=kind==="learner_progress"
      ? {...base,kind,payload:{reportDate,actualProgressPercentage:Number(percentage),summary:summary.trim(),
        ...(nextReviewDate?{nextReviewDate}:{})}}
      : {...base,kind,payload:{reportDate,deliveryNote:summary.trim(),capacityStatus}};
    setRetained(update);
    void submit(update);
  }
  function resetDraft(){
    setRetained(null);setMessage("");setError("");
    setTargetId("");setSummary("");setNextReviewDate("");setPercentage("0");
  }
  return (
    <ProviderAppShell
      testId="provider-learner-workspace"
      providerName={workspace.provider.name}
      memberRole={workspace.provider.memberRole}
      active="learners"
      title="Learners"
      description="Keep learners on track, with clear progress notes and employer-reviewed updates."
      collaborationAvailable={collaborationAvailable}
      actions={<button type="button" onClick={()=>void refresh().catch(()=>setError("Could not refresh learner updates."))} disabled={busy} className="lt-provider__secondary"><RefreshCw size={15}/> Refresh</button>}
    >
      {workspace.employers.length > 1 ? (
        <label className="lt-form-field lt-provider__field mb-5 max-w-md"><span className="lt-field-label">Employer</span>
          <select value={employerId} disabled={busy||Boolean(retained)} className="lt-provider__input"
            onChange={event=>{setEmployerId(event.target.value);resetDraft()}}>
            {workspace.employers.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      ) : employer ? <p className="mb-5 text-xs text-lt-muted">Connected employer <span className="ml-1 font-semibold text-lt-secondary">{employer.name}</span></p> : null}

      {message ? <p role="status" className="lt-provider__note mb-4" data-kind="success"><CheckCircle2 className="mr-2 inline" size={16}/>{message}</p> : null}
      {error ? <p role="alert" className="lt-provider__note mb-4" data-kind="error">{error}</p> : null}

      {employer ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <section className="lt-provider__card p-5 sm:p-6" aria-labelledby="provider-record-update">
            <div className="flex items-center gap-2">
              <ClipboardList size={19} className="text-lt-accent" aria-hidden="true" />
              <h2 id="provider-record-update" className="text-base font-semibold">Record an update</h2>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-lt-muted">Your evidence goes to the employer for review before it changes the learner record.</p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <fieldset disabled={busy||Boolean(retained)} className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
                <legend className="mb-2 text-xs font-semibold text-lt-secondary">Update type</legend>
                {([["learner_progress","Learner progress"],["programme_note","Programme note"]] as const).map(([value,label])=>
                  <label key={value} className={"inline-flex min-h-11 cursor-pointer items-center rounded-lg focus-within:ring-2 focus-within:ring-[#168777] focus-within:ring-offset-2 border px-4 text-xs font-semibold transition " +
                    (kind===value ? "border-[#7db6a7] bg-[#eaf4ef] text-[#11665a]" : "border-lt-border bg-white text-lt-secondary hover:bg-[#f7faf8]")}>
                    <input type="radio" className="sr-only" name="kind" checked={kind===value} disabled={busy||Boolean(retained)}
                      onChange={()=>{setKind(value);setTargetId(value==="learner_progress" ? employer.learners[0]?.id??"" : employer.programmes[0]?.id??"");setError("");}}/>
                    {label}
                  </label>)}
              </fieldset>

              <label htmlFor="delivery-target" className="lt-form-field lt-provider__field">
                <span className="lt-field-label">{kind==="learner_progress" ? "Learner" : "Programme"}</span>
                <select id="delivery-target" value={targetId} disabled={busy||Boolean(retained)} required
                  onChange={event=>setTargetId(event.target.value)} className="lt-provider__input">
                  <option value="">Choose {kind==="learner_progress" ? "a learner" : "a programme"}</option>
                  {options.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
              {!options.length && <p className="lt-provider__note" data-kind="error">No authorised {kind==="learner_progress"?"learners":"programmes"} are available for this employer.</p>}

              <div className="lt-form-grid grid gap-4 sm:grid-cols-2">
                <label htmlFor="delivery-date" className="lt-form-field lt-provider__field"><span className="lt-field-label">Date of evidence</span>
                  <input id="delivery-date" type="date" value={reportDate} required disabled={busy||Boolean(retained)}
                    onChange={event=>setReportDate(event.target.value)} className="lt-provider__input"/>
                </label>
                {kind==="learner_progress" ? <label htmlFor="delivery-progress" className="lt-form-field lt-provider__field"><span className="lt-field-label">Actual progress (%)</span>
                  <input id="delivery-progress" type="number" min="0" max="100" step="1" value={percentage} required disabled={busy||Boolean(retained)}
                    onChange={event=>setPercentage(event.target.value)} className="lt-provider__input"/>
                </label> : <label htmlFor="delivery-capacity" className="lt-form-field lt-provider__field"><span className="lt-field-label">Capacity outlook</span>
                  <select id="delivery-capacity" value={capacityStatus} disabled={busy||Boolean(retained)}
                    onChange={event=>setCapacityStatus(event.target.value as typeof capacityStatus)} className="lt-provider__input">
                    <option value="unknown">To confirm</option><option value="available">Available</option>
                    <option value="limited">Limited</option><option value="unavailable">Not available</option>
                  </select>
                </label>}
              </div>
              {kind==="learner_progress" && <label htmlFor="delivery-next-review" className="lt-form-field lt-provider__field"><span className="lt-field-label">Next review (optional)</span>
                <input id="delivery-next-review" type="date" min={reportDate} value={nextReviewDate} disabled={busy||Boolean(retained)}
                  onChange={event=>setNextReviewDate(event.target.value)} className="lt-provider__input"/>
              </label>}

              <label htmlFor="delivery-summary" className="lt-form-field lt-provider__field">
                <span className="lt-field-label">{kind==="learner_progress" ? "Progress evidence and next steps" : "Programme delivery note"}</span>
                <textarea id="delivery-summary" value={summary} required maxLength={1200} rows={4} disabled={busy||Boolean(retained)}
                  onChange={event=>setSummary(event.target.value)}
                  placeholder="What has changed, what has been achieved and what happens next?"
                  className="lt-provider__input min-h-28 leading-6"/>
              </label>

              {retained ? <div className="lt-provider__note border border-[#ead9b4] bg-[#fff9ed]">
                <p className="text-sm font-semibold">Submission not yet confirmed</p>
                <p className="mt-1 text-xs leading-5">The original update has been retained with its reference to prevent duplicate entries.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={()=>void submit(retained)} className="lt-provider__primary">Retry the same update</button>
                  <button type="button" disabled={busy} onClick={()=>{
                    void refresh().then(updated=>{
                      const found=updated.employers.flatMap(item=>item.updates).some(item=>item.requestKey===retained.idempotencyKey);
                      if(found){setRetained(null);setMessage("The original update is in the employer review queue.");}
                      else setError("No matching receipt yet. Retry the same update; do not create a duplicate.");
                    }).catch(()=>setError("Unable to check the saved status. Try again."));
                  }} className="lt-provider__secondary">Check status</button>
                </div>
              </div> : (
                <button type="submit" disabled={busy||!targetId||!summary.trim()} className="lt-provider__primary">
                  {busy ? "Sending update…" : "Submit for employer review"} <ArrowRight size={15}/>
                </button>
              )}
            </form>
          </section>

          <div className="min-w-0 space-y-5">
            <section className="lt-provider__card" aria-labelledby="provider-assigned-learners">
              <div className="lt-provider__card-head">
                <div className="flex items-center gap-2"><UsersRound size={18} className="text-lt-accent"/>
                  <h2 id="provider-assigned-learners" className="text-base font-semibold">Assigned learners <span className="text-xs font-normal text-lt-muted">({employer.learners.length})</span></h2>
                </div>
              </div>
              <div className="divide-y divide-lt-border">
                {employer.learners.map(learner=>
                  <button type="button" key={learner.id} disabled={busy||Boolean(retained)}
                    onClick={()=>{setKind("learner_progress");setTargetId(learner.id);}}
                    aria-pressed={kind==="learner_progress"&&targetId===learner.id}
                    className={"flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-[#f5f9f7] " + (kind==="learner_progress"&&targetId===learner.id ? "bg-[#eff7f2]" : "")}>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{learner.name}</p>
                      <p className="mt-1 text-xs text-lt-muted">{learner.programmeName}</p>
                    </div>
                    <span className="lt-provider__status">{kind==="learner_progress"&&targetId===learner.id ? "Selected" : "Choose"}</span>
                  </button>
                )}
                {!employer.learners.length && <p className="p-5 text-sm text-lt-muted">There are no enrolled learners assigned to your provider yet.</p>}
              </div>
            </section>

            <section className="lt-provider__card" aria-labelledby="provider-submission-history">
              <div className="lt-provider__card-head">
                <div className="flex items-center gap-2"><FileText size={18} className="text-lt-accent"/><h2 id="provider-submission-history" className="text-base font-semibold">Recent submissions</h2></div>
                <span className="text-xs text-lt-muted">{recent.length} total</span>
              </div>
              <div className="divide-y divide-lt-border">
                {recent.length ? recent.slice(0,15).map(item=>
                  <article key={item.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-lt-secondary">{item.kind==="learner_progress"?"Progress":"Programme note"} · {item.reportDate}</p>
                      <span className="lt-provider__status">{item.status==="pending"?"Awaiting review":item.status==="accepted"?"Accepted":"Not accepted"}</span>
                    </div>
                    <p className="mt-2 line-clamp-3 text-sm leading-6">{item.kind==="learner_progress"&&"summary" in item.payload ? item.payload.summary : "deliveryNote" in item.payload ? item.payload.deliveryNote : ""}</p>
                    <p className="mt-2 text-xs text-lt-muted">{item.promotedProgressId?"Included in official learner progress":item.status==="pending"?"Pending employer acknowledgement":"Employer "+item.status}</p>
                  </article>
                ) : <p className="p-5 text-sm text-lt-muted">Nothing submitted yet. An update will appear here after you send it.</p>}
              </div>
            </section>
          </div>
        </div>
      ) : <p role="alert" className="lt-provider__note" data-kind="error">No authorised employer is currently available.</p>}
    </ProviderAppShell>
  );
}
