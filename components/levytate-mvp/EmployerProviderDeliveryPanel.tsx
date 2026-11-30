"use client";

import { CheckCircle2, Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMvpWorkspace } from "@/components/levytate-mvp/MvpWorkspaceStore";
import { EmployerProviderShowcasePreview } from "@/components/levytate-mvp/EmployerProviderShowcasePreview";
import { authenticatedClientFetch, type ClientIdentity } from "@/lib/levytate/client-session";
import type { EmployerDeliveryWorkspace, ProviderDeliveryUpdateView } from "@/lib/levytate/provider-delivery";

type ProviderDeliveryResponse = { ok?: boolean; workspace?: EmployerDeliveryWorkspace; message?: string };
type ProviderAction = { action: "grant"; providerId: string; enabled: boolean } |
  { action: "review"; updateId: string; decision: "accepted"|"rejected"; expectedLearnerRevision: number|null };

function updateSummary(update: ProviderDeliveryUpdateView) {
  return update.kind === "learner_progress"
    ? "summary" in update.payload ? update.payload.summary : ""
    : "deliveryNote" in update.payload ? update.payload.deliveryNote : "";
}

export function EmployerProviderDeliveryPanel() {
  const { meta } = useMvpWorkspace();
  const [workspace, setWorkspace] = useState<EmployerDeliveryWorkspace|null>(null);
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const pending = useRef<ProviderAction|null>(null);
  const expected:ClientIdentity|null = meta?.userEmail && meta?.organisationId ? {email:meta.userEmail,organisationId:meta.organisationId} : null;
  const allowed = meta?.userRole==="Employer Admin" || meta?.userRole==="Apprenticeship Lead";

  const refresh=useCallback(async()=>{
    if(!expected)return;
    setLoading(true);
    try{
      const response=await authenticatedClientFetch("/api/levytate-employer/provider-delivery",{},expected);
      if(response.status===404){setAvailable(false);setWorkspace(null);return;}
      const body=await response.json().catch(()=>null) as ProviderDeliveryResponse|null;
      if(!response.ok || !body?.ok || !Array.isArray(body.workspace?.updates) || !Array.isArray(body.workspace?.grants)){
        throw Error(body?.message||"Could not load provider evidence.");
      }
      setWorkspace(body.workspace);
      setAvailable(true);
      pending.current=null;
      setError("");
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Could not load provider evidence.");
    }finally{setLoading(false);}
  },[expected?.email,expected?.organisationId]);

  useEffect(()=>{if(allowed && expected)void refresh();},[allowed,refresh,expected?.email,expected?.organisationId]);

  async function act(action:ProviderAction){
    if(!expected||busy||pending.current)return;
    pending.current=action;
    setBusy(true);setError("");setMessage("");
    try{
      const response=await authenticatedClientFetch("/api/levytate-employer/provider-delivery",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action),
      },expected);
      const body=await response.json().catch(()=>null) as ProviderDeliveryResponse|null;
      if(!response.ok||!body?.ok||!body.workspace){
        throw Error(body?.message||"The provider action could not be confirmed.");
      }
      setWorkspace(body.workspace);
      pending.current=null;
      setMessage(action.action==="grant"?(action.enabled?"Delivery access granted.":"Delivery access revoked."):action.decision==="accepted"?"Provider evidence accepted and recorded.":"Provider evidence rejected with its history retained.");
    }catch(cause){
      setError(cause instanceof Error?cause.message:"The action could not be confirmed.");
    }finally{setBusy(false);}
  }

  if(!allowed)return null;
  if(!available&&!loading&&!error)return null;
  const pendingUpdates=workspace?.updates.filter(update=>update.status==="pending")??[];
  return <section data-testid="employer-provider-delivery" className="lt-panel min-w-0 p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><p className="lt-eyebrow">Provider collaboration</p>
        <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em]">Delivery access & provider reports</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-lt-muted">Decide which training partners may share information. Review their programme notes and learner progress before these affect official records.</p>
      </div>
      <button type="button" onClick={()=>void refresh()} disabled={busy||loading} aria-label="Refresh provider delivery evidence"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-lt-border px-3 text-xs font-semibold text-lt-secondary disabled:opacity-50">
        <RefreshCw size={15}/>{loading?"Loading…":"Refresh"}
      </button>
    </div>

    {error?<p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{error} {pending.current?"The original action may have been recorded. Use Refresh to inspect its saved state before making a different decision.":""}</p>:null}
    {message?<p role="status" className="mt-4 rounded-xl bg-[#eaf5f1] p-3 text-sm font-medium text-lt-accent">{message}</p>:null}
    {workspace?<div className="mt-5 grid gap-5 lg:grid-cols-2">
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={17} className="text-lt-accent"/> Provider permissions</h3>
        <div className="mt-3 grid gap-2">{workspace.grants.map(grant=>
          <div key={grant.providerId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lt-border bg-white px-4 py-3">
            <div className="min-w-0"><p className="text-sm font-semibold">{grant.providerName}</p><p className="mt-1 text-xs text-lt-muted">{grant.enabled?"Can submit delivery evidence for this employer":"No access to delivery records"}</p></div>
            <button type="button" disabled={busy||Boolean(pending.current)} onClick={()=>void act({action:"grant",providerId:grant.providerId,enabled:!grant.enabled})}
              className="min-h-11 rounded-xl bg-[#102c3d] px-4 text-xs font-semibold text-white disabled:opacity-40">{grant.enabled?"Revoke":"Grant access"}</button>
          </div>)}
        {!workspace.grants.length?<p className="rounded-xl border border-dashed p-4 text-sm text-lt-muted">Select a provider in My Providers before sharing delivery records.</p>:null}</div>
      </div>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Clock3 size={17} className="text-lt-accent"/> Reports awaiting review <span className="rounded-full bg-lt-soft px-2 py-0.5 text-xs">{pendingUpdates.length}</span></h3>
        <div className="mt-3 grid gap-2">{pendingUpdates.map(update=>
          <article key={update.id} className="rounded-xl border border-lt-border bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.09em] text-lt-accent">{update.kind==="learner_progress"?"Learner progress":"Programme delivery"} · {update.reportDate}</p>
            <p className="mt-2 text-sm leading-6">{updateSummary(update)}</p>
            <p className="mt-2 text-xs text-lt-muted">Provider submission · review before inclusion in an official record.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy||Boolean(pending.current)} onClick={()=>void act({action:"review",updateId:update.id,decision:"accepted",expectedLearnerRevision:update.expectedLearnerRevision??null})}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#102c3d] px-4 text-xs font-semibold text-white disabled:opacity-40"><CheckCircle2 size={15}/> Accept evidence</button>
              <button type="button" disabled={busy||Boolean(pending.current)} onClick={()=>void act({action:"review",updateId:update.id,decision:"rejected",expectedLearnerRevision:update.expectedLearnerRevision??null})}
                className="min-h-10 rounded-lg border border-lt-border px-4 text-xs font-semibold disabled:opacity-40">Reject</button>
            </div>
          </article>)}
          {!pendingUpdates.length?<p className="rounded-xl border border-dashed p-4 text-sm text-lt-muted">No reports awaiting review. Accepted and rejected submissions remain in the provider evidence history.</p>:null}
        </div>
      </div>
    </div>:loading?<p className="mt-4 text-sm text-lt-muted">Loading delivery access…</p>:null}
    {available && expected ? <div className="mt-6"><EmployerProviderShowcasePreview identity={expected}/></div> : null}
  </section>;
}
