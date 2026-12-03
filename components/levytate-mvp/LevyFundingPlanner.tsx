"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { decodePlannerFile } from "@/lib/levytate/finance/levy-planner-file";
import { FinanceForecastComparison } from "@/components/levytate-mvp/FinanceForecastComparison";
import { CalendarDays, ChevronDown, Download, Plus, Trash2, SlidersHorizontal, Upload, Pencil, X, Check, Database, ArrowUpRight } from "lucide-react";
import { useMvpWorkspace } from "@/components/levytate-mvp/MvpWorkspaceStore";
import { useLevyTateStandards } from "@/components/levytate-mvp/LevyTateStandardsProvider";
import { formatGbp, monthLabel } from "@/lib/levytate/finance/calculations";
import type { LevyFinanceSummary } from "@/lib/levytate/finance/types";
import { addMonths, cohortEligibility, expiryMonth, forecastLevy, fundingRuleVersion, fundingSources, validatePlanner, type PlannedCohort, type PlannerInputs } from "@/lib/levytate/finance/levy-planner";
import { initialPlanFromEvidence, reconcileImportedEvidence, applyLatestDasEvidence } from "@/lib/levytate/finance/levy-planner-evidence";
import { makeFinanceSalesDemo, type FinanceDemoKind, type FinanceDemoPreset } from "@/lib/levytate/finance/sales-demo-scenario";

const fieldClass="lt-control h-11 w-full min-w-0 px-3 text-sm focus:outline-none";
const panelClass="lt-panel p-4 sm:p-5";
const buttonClass="lt-button lt-primary";
const subtleClass="lt-button lt-secondary";
const gbp=(p:number)=>Number.isFinite(p)?formatGbp(p):"—";
const todayMonth=()=>new Date().toISOString().slice(0,7);
const scrollBehaviour=():ScrollBehavior=>window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";

function Field({label,children}:{label:string;children:ReactNode}){return <label className="lt-label lt-form-field"><span className="lt-field-label">{label}</span>{children}</label>;}
function MoneyField({label,value,onChange}:{label:string;value:number;onChange:(p:number)=>void}) {return <Field label={label}><input className={fieldClass} type="number" min="0" max="1000000000" step="0.01" value={Number.isFinite(value)?value/100:""} onChange={e=>onChange(e.target.value===""?NaN:Math.round(Number(e.target.value)*100))}/></Field>;}
function NumberField({label,value,onChange,min,max}:{label:string;value:number;onChange:(n:number)=>void;min:number;max:number}) {return <Field label={label}><input className={fieldClass} type="number" min={min} max={max} step="1" value={Number.isFinite(value)?value:""} onChange={e=>onChange(e.target.value===""?NaN:Number(e.target.value))}/></Field>;}
function MonthField({label,value,onChange}:{label:string;value:string;onChange:(s:string)=>void}){return <Field label={label}><input className={fieldClass} type="month" value={value} onChange={e=>onChange(e.target.value)}/></Field>;}
function Metric({label,value,copy,tone=false,primary=false}:{label:string;value:string;copy:string;tone?:boolean;primary?:boolean}){return <div className={`lt-finance-metric${primary?" lt-finance-metric-primary":""}`}><p className="lt-finance-metric-label">{label}</p><p className={`lt-finance-number font-semibold tabular-nums ${tone?"text-lt-risk":"text-lt-ink"}`}>{value}</p><p className="lt-finance-metric-copy">{copy}</p></div>;}
function download(name:string,content:string,type:string){const url=URL.createObjectURL(new Blob([content],{type}));const anchor=document.createElement("a");anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
type SavedScenario={id:string;name:string;input:PlannerInputs};

export function LevyFundingPlanner({summary,actuals,importPanel,onChooseFile,uploadDisabled=false,dataMessage,refreshing=false,illustrative=false,salesDemoKey=null}:{summary:LevyFinanceSummary;actuals?:ReactNode;importPanel?:ReactNode;onChooseFile?:(file?:File)=>void;uploadDisabled?:boolean;dataMessage?:string;refreshing?:boolean;illustrative?:boolean;salesDemoKey?:FinanceDemoKind|null}) {
  const {data}=useMvpWorkspace();
  const {selectableStandards:standards,loading:standardsLoading}=useLevyTateStandards();
  const [plan,setPlan]=useState<PlannerInputs>(()=>salesDemoKey?makeFinanceSalesDemo(salesDemoKey,"investment").input:initialPlanFromEvidence(summary,todayMonth()));
  const planWasEdited=useRef(false);
  const demoCustomised=useRef(false);
  const [demoLoaded,setDemoLoaded]=useState(Boolean(salesDemoKey));
  const [demoPreset,setDemoPreset]=useState<FinanceDemoPreset>("investment");
  const [editor,setEditor]=useState<PlannedCohort|null>(null);
  const [search,setSearch]=useState("");
  const [scenarioName,setScenarioName]=useState(salesDemoKey?"Targeted investment · DEMO":"Investment plan");
  const [saved,setSaved]=useState<SavedScenario[]>([]);
  const [message,setMessage]=useState("");
  const [confirmedOpening,setConfirmedOpening]=useState(false);
  const [showMonths,setShowMonths]=useState(false);

  const [confirmedCommitments,setConfirmedCommitments]=useState(false);
  const [assumptionsOpen,setAssumptionsOpen]=useState(false);
  const editorRef=useRef<HTMLDivElement>(null);
  const outlookRef=useRef<HTMLElement>(null);
  const assumptionRef=useRef<HTMLDivElement>(null);
  const programmeSearchRef=useRef<HTMLInputElement>(null);
  const scenarioRef=useRef<HTMLDetailsElement>(null);
  const historyRef=useRef<HTMLDetailsElement>(null);
  const evidenceKey=JSON.stringify([summary.currentBalance,summary.latestMonth,summary.monthly.length,summary.latest?.levyReceivedPence,summary.latest?.apprenticeshipSpendPence]);
  const [reviewedEvidence,setReviewedEvidence]=useState(evidenceKey);
  const previouslyLoadedEvidence=useRef(evidenceKey);
  const evidenceChanged=reviewedEvidence!==evidenceKey;
  // The Finance view may mount before its async DAS read or while an import is
  // previewed. On new evidence, repair only an untouched default plan.
  // Once anyone edits a plan, preserve all their assumptions until an explicit
  // "Apply latest DAS evidence" action, which itself retains their cohorts.
  useEffect(()=>{
    if(previouslyLoadedEvidence.current===evidenceKey)return;
    previouslyLoadedEvidence.current=evidenceKey;
    setConfirmedOpening(false);
    setConfirmedCommitments(false);
    const hasEdits=planWasEdited.current;
    if(!hasEdits){
      setDemoLoaded(false);
      setPlan(previous=>reconcileImportedEvidence(previous,summary,todayMonth(),false).plan);
      setReviewedEvidence(evidenceKey);
      setMessage("Imported DAS figures are now the forecast starting point. Review the historic balance, future receipts and commitments before relying on the outlook.");
    }else{
      setMessage("New DAS evidence has arrived. Your custom forecast has been preserved until you choose to update its opening balance.");
    }
  },[evidenceKey,summary]);
  const liveLearners=data?.learnerRecords?.filter(r=>r.recordStatus==="Active" && !["withdrawn","achieved","completed_without_achievement","pre_enrolment"].includes(r.lifecycleStatus)).length??null;
  const approvedApplications=data?.applications?.filter(a=>a.status==="Approved for Enrolment").length??null;
  const patch=(change:Partial<PlannerInputs>)=>{
    planWasEdited.current=true;
    demoCustomised.current=true;
    setPlan(p=>({...p,...change}));
  };
  function chooseSalesDemo(preset:FinanceDemoPreset) {
    if(!salesDemoKey)return;
    if((editor||demoCustomised.current)&&!window.confirm("Replace your current planning changes with a fictional presentation scenario? No DAS transactions will be changed."))return;
    const demo=makeFinanceSalesDemo(salesDemoKey,preset);
    planWasEdited.current=true;
    demoCustomised.current=false;
    setPlan(demo.input);
    setScenarioName(demo.name+" · DEMO");
    setDemoPreset(preset);
    setDemoLoaded(true);
    setEditor(null);
    setSearch("");
    setConfirmedOpening(false);
    setConfirmedCommitments(false);
    setReviewedEvidence(evidenceKey);
    setMessage("Fictional planning assumptions loaded. Explore the chart, adjust a cohort or save the example. Uploaded DAS history is unchanged.");
  }
  function clearSalesDemo() {
    if((editor||demoCustomised.current)&&!window.confirm("Discard your planning edits and return to the uploaded DAS defaults?"))return;
    planWasEdited.current=true;
    demoCustomised.current=false;
    setPlan(initialPlanFromEvidence(summary,todayMonth()));
    setDemoLoaded(false);
    setEditor(null);
    setScenarioName("Investment plan");
    setConfirmedOpening(false);
    setConfirmedCommitments(false);
    setReviewedEvidence(evidenceKey);
    setMessage("Demo assumptions cleared. The original imported DAS transactions and balance have not changed.");
  }
  function applyImportedDasEvidence(){
    if(editor){
      setMessage("Finish or cancel the unsaved cohort edit before updating forecast evidence.");
      return;
    }
    if(plan.openingFunds.length&&!window.confirm("Replace the opening balance and clear the existing fund-age entries? Existing cohorts and commitments will be kept."))return;
    planWasEdited.current=true;
    demoCustomised.current=false;
    setDemoLoaded(false);
    setPlan(previous=>applyLatestDasEvidence(previous,summary,todayMonth()));
    setConfirmedOpening(false);
    setConfirmedCommitments(false);
    setReviewedEvidence(evidenceKey);
    setMessage("Latest recorded DAS balance applied. Please review future receipts and existing commitments. No cohort or transfer plan was removed.");
  }
  const draftPlan=useMemo(()=>editor?{...plan,cohorts:plan.cohorts.some(c=>c.id===editor.id)?plan.cohorts.map(c=>c.id===editor.id?editor:c):[...plan.cohorts,editor]}:plan,[plan,editor]);
  const draftErrors=useMemo(()=>editor?validatePlanner(draftPlan):[],[draftPlan,editor]);
  const canPreview=Boolean(editor&&editor.standardId&&!draftErrors.length);
  const displayedPlan=canPreview?draftPlan:plan;
  const errors=useMemo(()=>validatePlanner(plan),[plan]);
  const result=useMemo(()=>errors.length&&!canPreview?null:forecastLevy(displayedPlan),[displayedPlan,errors,canPreview]);
  const baseline=useMemo(()=>errors.length?null:forecastLevy(plan,false),[plan,errors]);
  const committed=useMemo(()=>errors.length?null:forecastLevy(plan),[plan,errors]);
  function updateCohort(id:string,change:Partial<PlannedCohort>){setEditor(c=>c?.id===id?{...c,...change}:c);}
  function newCohort(){
    if(plan.cohorts.length>=50||editor)return;
    const first=/^20\d\d-(0[1-9]|1[0-2])$/.test(plan.openingMonth)?addMonths(plan.openingMonth,1):todayMonth();
    const start=first>todayMonth()?first:todayMonth();
    setSearch("");
    setEditor({id:crypto.randomUUID(),name:`Cohort ${plan.cohorts.length+1}`,standardId:"",standardTitle:"",level:4,startMonth:start,learners:1,pricePence:0,bandPence:0,durationMonths:12,assessmentMonths:3,ageAtStart:25,exception:"none",route:"levy",fundingChecked:false,department:""});
    requestAnimationFrame(()=>{programmeSearchRef.current?.focus({preventScroll:true});programmeSearchRef.current?.scrollIntoView({block:"nearest",behavior:scrollBehaviour()});});
  }
  function openAssumptions(){
    setAssumptionsOpen(true);
    requestAnimationFrame(()=>assumptionRef.current?.scrollIntoView({block:"start",behavior:scrollBehaviour()}));
  }
  function openDisclosure(target:HTMLDetailsElement|null){if(!target)return;target.open=true;requestAnimationFrame(()=>target.scrollIntoView({block:"start",behavior:scrollBehaviour()}));}
  function acceptCohort(){
    if(!editor||!canPreview)return;
    const existing=plan.cohorts.some(c=>c.id===editor.id);
    patch({cohorts:existing?plan.cohorts.map(c=>c.id===editor.id?editor:c):[...plan.cohorts,editor]});
    setEditor(null);setSearch("");
    requestAnimationFrame(()=>{outlookRef.current?.focus({preventScroll:true});outlookRef.current?.scrollIntoView({block:"nearest",behavior:scrollBehaviour()});});
  }
  function selectStandard(c:PlannedCohort,id:string){
    const s=standards.find(item=>item.id===id);
    if(!s){updateCohort(c.id,{standardId:"",standardTitle:"",fundingChecked:false});return;}
    const duration=String(s.typicalDuration??"").match(/(\d+(?:\.\d+)?)\s*(month|year)/i);
    const months=duration?Math.round(Number(duration[1])*(duration[2].toLowerCase()==="year"?12:1)):12;
    updateCohort(c.id,{standardId:s.referenceCode||s.id,standardTitle:s.title,level:s.level,bandPence:(s.fundingBand??0)*100,pricePence:c.pricePence>0?c.pricePence:(s.fundingBand??0)*100,durationMonths:Math.min(72,Math.max(8,months)),fundingChecked:false});
  }
  function saveScenario(){if(editor||errors.length||!scenarioName.trim()||saved.length>=20)return;planWasEdited.current=true;setSaved(s=>[...s,{id:crypto.randomUUID(),name:scenarioName.trim(),input:structuredClone(plan)}]);setMessage("Scenario saved for this Finance session. Export a copy to retain it after leaving Finance.");}
  async function importPlan(file?: File) {
    if (!file) return;
    try {
      if (!file.name.toLowerCase().endsWith(".json") || file.size>512*1024) throw new Error("Choose a LevyTate plan JSON file under 512 KB.");
      const next=decodePlannerFile(JSON.parse(await file.text()));
      if(editor&&!window.confirm("Discard the unsaved cohort edit?"))return;planWasEdited.current=true;demoCustomised.current=false;setDemoLoaded(false);setPlan(next.plan);setScenarioName(next.scenarioName);setConfirmedOpening(false);setConfirmedCommitments(false);setReviewedEvidence(evidenceKey);setEditor(null);setMessage(next.convertedPrivateCohorts ? `${next.convertedPrivateCohorts} legacy private-budget cohort(s) converted into unconfirmed levy scenarios. Review their standards and bands before using the plan.` : "Plan loaded. Reconfirm the opening balance, funding evidence and commitments before using it.");
    } catch(error){setMessage(error instanceof Error?error.message:"The plan could not be read.");}
  }
  function exportForecast(){if(editor||!result||!baseline)return;const header="Month,Opening balance GBP,Levy receipts GBP,Existing due GBP,Transfers due GBP,Unfunded transfers GBP,Proposed due GBP,Levy used GBP,Modelled expiry GBP,Existing employer cash GBP,Proposed employer cash GBP,Closing balance GBP,Baseline closing GBP,Unknown age GBP";const lines=result.rows.map((r,i)=>[r.month,...[r.opening,r.receipts,r.existingDue,r.transfersDue,r.transfersUnfunded,r.proposedDue,r.levyUsed,r.expired,r.existingCash,r.proposedCash,r.closing,baseline.rows[i].closing,r.unaged].map(v=>(v/100).toFixed(2))].join(","));download("levytate-forecast.csv",[header,...lines].join("\n"),"text/csv;charset=utf-8");}

  const c=editor;
  const selected=c?standards.find(s=>(s.referenceCode||s.id)===c.standardId):undefined;
  const searchTerms=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filteredStandards=standards.filter(s=>s.id===selected?.id||searchTerms.every(term=>`${s.title} ${s.referenceCode} Level ${s.level}`.toLowerCase().includes(term)));
  const providers=selected?(data?.providerProgrammes??[]).filter(p=>p.status==="Active"&&p.recordStatus==="Active"&&p.linkedStandardIds.includes(selected.id)).flatMap(p=>(data?.providers??[]).filter(v=>v.providerId===p.providerId&&v.status==="Active"&&v.verificationStatus==="verified").map(v=>v.providerName)):[];
  const eligibility=c?cohortEligibility(c):null;
  const stale=summary.currentBalance.asOf&&summary.currentBalance.asOf.slice(0,7)<addMonths(todayMonth(),-1);
  const outsideRules=(result?.rows.at(-1)?.month??"")>"2027-07"||displayedPlan.cohorts.some(c=>cohortEligibility(c).provisional);
  const excluded=displayedPlan.cohorts.filter(item=>!cohortEligibility(item).forecastable).length;
  const indicative=displayedPlan.cohorts.filter(item=>{const status=cohortEligibility(item);return status.forecastable&&!status.eligible;}).length;
  const totalStarts=displayedPlan.cohorts.reduce((n,c)=>n+c.learners,0);
  const contractValue=displayedPlan.cohorts.reduce((n,c)=>n+c.pricePence*c.learners,0);
  const actualBalance=summary.currentBalance.amountPence;

  const asOf=summary.currentBalance.asOf;
  const hasImportedTransactions=summary.monthly.length>0;
  const unaged=plan.openingPence-plan.openingFunds.reduce((n,f)=>n+f.amountPence,0);
  const forecastEnd=result?.rows.at(-1)?.month;
  const existingDue=result?.rows.reduce((total,row)=>total+row.existingDue+row.transfersDue,0);
  const evidenceDate=asOf?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(asOf)):null;
  const evidenceStatus=evidenceChanged?"New evidence to review":demoLoaded?"Illustrative assumptions · not verified":actualBalance===undefined?"Opening balance needed":unaged>0?"Expiry unknown · add fund ages":!confirmedOpening||!confirmedCommitments?"Review forecast inputs":"Forecast inputs reviewed";
  return <div className="lt-finance-frame grid min-w-0 gap-3" data-testid="levy-funding-planner">
    <section className="lt-finance-toolbar">
      <div className="min-w-0"><h2 className="text-lg font-semibold tracking-tight">Plan your next investment</h2><p className="mt-0.5 text-xs text-lt-muted">Your levy position, commitments and proposed starts, together.</p></div>
      <div className="lt-finance-actions">
        {actuals?<button type="button" className={subtleClass} onClick={()=>openDisclosure(historyRef.current)}>DAS history</button>:null}
        <button type="button" className={subtleClass} onClick={()=>openDisclosure(scenarioRef.current)}><Download size={14} aria-hidden="true"/> Plans &amp; exports</button>
        {onChooseFile?<label className={subtleClass+` lt-finance-upload ${uploadDisabled?"opacity-50":"cursor-pointer"}`}><Upload size={14} aria-hidden="true"/> Update DAS<input aria-label="Update DAS CSV" type="file" accept=".csv,text/csv" className="sr-only" disabled={uploadDisabled} onChange={e=>{const file=e.target.files?.[0];e.target.value="";onChooseFile(file);}}/></label>:null}
        <button type="button" onClick={newCohort} disabled={Boolean(editor)||plan.cohorts.length>=50} className={buttonClass}><Plus size={16} aria-hidden="true"/> Plan a cohort</button>
      </div>
    </section>
    {salesDemoKey?<section data-testid="finance-demo-walkthrough" className="lt-finance-demo-workspace rounded-xl border border-[#159b8f]/25 bg-[#f3f9f6] p-3 sm:p-4" aria-label="Fictional DAS demonstration scenarios">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.12em] text-lt-accent">Fictional prospect demonstration</p>
          <h3 className="mt-1 text-sm font-semibold text-lt-ink">What would happen if we invested more of our levy?</h3>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-lt-secondary">The uploaded mock DAS transaction history stays unchanged. Fund ages, future receipts, existing commitments, transfers and new starts below are illustrative planning assumptions — not reconciled DAS or approved enrolments.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Demonstration scenario">
          {([["expiry","Funding at risk"],["investment","Targeted starts"],["stretch","Scale-up stress test"]] as const).map(([preset,label])=>
            <button type="button" key={preset} aria-pressed={demoLoaded&&demoPreset===preset&&!demoCustomised.current}
              onClick={()=>chooseSalesDemo(preset)} className={"min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors "+(demoLoaded&&demoPreset===preset&&!demoCustomised.current?"border-[#1f786c] bg-[#173a46] text-white":"border-[#cdded5] bg-white text-[#2b4a50] hover:border-[#159b8f]")}>{label}</button>
          )}
          {demoLoaded?<button type="button" onClick={clearSalesDemo} className="min-h-10 rounded-lg px-3 text-xs font-semibold text-lt-muted hover:bg-white">Clear demo</button>:null}
        </div>
      </div>
      {demoLoaded?<p role="status" data-testid="finance-demo-active" className="mt-3 border-t border-[#d4e9dc] pt-2 text-xs font-semibold text-[#11695f]">Illustrative scenario · {demoPreset==="expiry"?"no proposed starts":demoPreset==="investment"?"two proposed cohorts":"deliberate high-volume stress test"} · all future values are assumptions. No provider or learner eligibility has been verified.</p>:null}
    </section>:null}
    {refreshing?<p role="status" className="text-xs text-lt-muted">Refreshing DAS evidence. Showing the last loaded values.</p>:null}
    {dataMessage&&!importPanel?<p role="alert" className="rounded-lg border border-[#ad344e]/20 bg-[#fff2f4] p-3 text-xs text-lt-risk">{dataMessage}</p>:null}
    {importPanel?<section aria-label="DAS import preview" className="min-w-0">{importPanel}</section>:null}
    <section className="lt-finance-metrics" aria-label="Levy position and planning summary" data-testid="finance-summary">
      <Metric label="Latest DAS balance" value={actualBalance===undefined?"Not available":gbp(actualBalance)} copy={evidenceDate?`${salesDemoKey?"Mock DAS":summary.currentBalance.source==="manual"?"Manually confirmed":"Reported"} · ${evidenceDate}`:hasImportedTransactions?"Confirm the opening balance":"Import DAS evidence to begin"} primary/>
      <Metric label="Projected balance" value={result?gbp(result.closing):"—"} copy={forecastEnd?`Forecast · ${monthLabel(forecastEnd)}`:"Check forecast assumptions"}/>
      <Metric label="Modelled future expiry" value={unaged>0?"Unknown":result?gbp(result.expiry):"—"} copy={unaged>0?"Add the ages of opening funds":`Forecast · next ${plan.horizon} months`} tone={Boolean(result?.expiry)&&unaged<=0}/>
      <Metric label="Employer contribution" value={result?gbp(result.cash):"—"} copy={`Co-investment / above band · ${plan.horizon}m`} tone={Boolean(result?.cash)}/>
      <Metric label="Existing commitments" value={existingDue===undefined?"—":gbp(existingDue)} copy={`Estimated payments & transfers · ${plan.horizon}m`}/>
      <Metric label="Planned investment" value={gbp(contractValue)} copy={`${totalStarts} proposed starts${canPreview?" · unsaved preview":" · programme value"}${excluded?` · ${excluded} excluded`:""}`}/>
    </section>
    <details className="lt-finance-evidence" data-testid="finance-evidence-status">
      <summary className="lt-finance-evidence-summary">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><Database size={15} className="shrink-0 text-lt-accent" aria-hidden="true"/><strong>{illustrative||salesDemoKey?"Fictional DAS history":asOf?"DAS evidence":hasImportedTransactions?"DAS transactions":"No DAS evidence yet"}</strong><span>{evidenceDate?`${stale?"Historical · ":""}${evidenceDate}`:summary.latestMonth?`Transactions through ${monthLabel(summary.latestMonth)}`:"Upload transactions to establish your starting point"}</span>{summary.unknownTransactions.length?<span className="font-semibold text-lt-warning">· {summary.unknownTransactions.length} unclassified rows</span>:null}</span>
        <span className="flex shrink-0 items-center gap-2 font-semibold text-lt-warning">{evidenceStatus}<ChevronDown size={15} aria-hidden="true"/></span>
      </summary>
      <div className="lt-finance-evidence-detail">
        <div className="min-w-0 flex-1"><p className="font-semibold">Planning estimates · {demoLoaded?"Fictional fund ages and future payments — not verified":evidenceChanged?"New DAS evidence needs review":!confirmedOpening||!confirmedCommitments?"Review assumptions":unaged>0?"Fund ages incomplete":"Review before committing"}</p><p className="mt-1 text-lt-muted">
          {evidenceChanged?"New DAS evidence is available; your custom plan still uses its previous assumptions. ":stale?"The imported DAS balance is historical, not a live balance. ":""}
          {asOf?`Forecast starts from ${gbp(plan.openingPence)} in ${monthLabel(plan.openingMonth)}; latest source balance recorded ${asOf}. `:"No recorded DAS opening balance is available. "}
          {unaged>0?`${gbp(unaged)} of opening funds have no confirmed age; future expiry cannot be reliably calculated. `:""}
          {outsideRules?"Rules after July 2027 are provisional.":""}
        </p></div>
        <div className="flex flex-wrap items-center gap-3">{evidenceChanged&&actualBalance!==undefined?<button type="button" onClick={applyImportedDasEvidence} disabled={Boolean(editor)} className={buttonClass}>Apply latest DAS evidence</button>:null}<button type="button" onClick={openAssumptions} className={subtleClass}><SlidersHorizontal size={14} aria-hidden="true"/> Review inputs</button></div>
      </div>
    </details>
    {message&&!message.startsWith("Imported DAS figures are now")?<p role="status" className="rounded-lg bg-[#eef5f1] px-3 py-2 text-xs leading-5 text-lt-secondary">{message}</p>:null}
    {errors.length?<section role="alert" className="rounded-xl border border-[#ad344e]/20 bg-[#fff2f4] p-3 text-xs text-lt-risk"><p className="font-semibold">Complete the forecast assumptions</p>{errors.map(e=><p key={e} className="mt-1">{e}</p>)}</section>:null}
    <div className="lt-finance-grid grid min-w-0 items-start gap-4" data-testid="funding-decision-workspace">
      <div className="lt-finance-outlook grid min-w-0 gap-3">
        <section ref={outlookRef} tabIndex={-1} aria-label="Funding outlook" className={panelClass+" lt-finance-forecast"}>
          {result&&baseline?<FinanceForecastComparison baseline={baseline} planned={result} horizon={plan.horizon} unknownOpeningPence={unaged} excludedCohorts={excluded}
            description={editor?(canPreview?"Live preview of unsaved cohort":"Current plan · complete the cohort to preview it"):"Existing commitments compared with proposed starts"}
            horizonControl={<div className="lt-finance-horizon" role="group" aria-label="Forecast horizon">{([12,24,36,48] as const).map(n=><button key={n} type="button" aria-pressed={plan.horizon===n} onClick={()=>patch({horizon:n})}>{n}<span className="sr-only"> months</span><span aria-hidden="true">m</span></button>)}</div>}
          />:<div className="my-4 rounded-lg bg-[#f8fbfa] p-4 text-sm text-lt-muted">Enter valid forecast assumptions to see your outlook.</div>}
        </section>
        {result&&baseline?<section className={panelClass}><button type="button" onClick={()=>setShowMonths(x=>!x)} className="flex w-full items-center justify-between text-left text-sm font-semibold" aria-expanded={showMonths}>Monthly breakdown <ChevronDown size={17}/></button>{showMonths?<><div className="mt-3 flex justify-end"><button type="button" className={subtleClass} disabled={Boolean(editor)} onClick={exportForecast}><Download size={14}/> Export CSV</button></div><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[650px] text-xs"><thead><tr className="border-b text-left text-lt-muted">{["Month","Receipts","Existing due","Transfers","New starts","Levy used","Expiry","Cash existing","Cash planned","Levy existing","Levy planned"].map(t=><th key={t} className="p-2">{t}</th>)}</tr></thead><tbody>{result.rows.map((r,index)=><tr key={r.month} className="border-b border-[#102c3d]/5">{[monthLabel(r.month),gbp(r.receipts),gbp(r.existingDue),gbp(r.transfersDue),gbp(r.proposedDue),gbp(r.levyUsed),unaged>0?"Unknown":gbp(r.expired),gbp(baseline.rows[index].existingCash+baseline.rows[index].proposedCash),gbp(r.existingCash+r.proposedCash),gbp(baseline.rows[index].closing),gbp(r.closing)].map((value,i)=><td className="whitespace-nowrap p-2 tabular-nums" key={i}>{value}</td>)}</tr>)}</tbody></table></div></>:null}</section>:null}
      </div>
      <div ref={editorRef} className="lt-finance-planning grid min-w-0 scroll-mt-24 gap-3">
        {c?<section className={panelClass+" lt-finance-cohort-editor"} data-testid="cohort-editor"><div className="flex items-center justify-between gap-2"><h4 className="font-semibold">{plan.cohorts.some(x=>x.id===c.id)?"Edit cohort":"New cohort"}</h4><button type="button" aria-label="Cancel cohort edit" onClick={()=>{setEditor(null);setSearch("");}} className="rounded-lg p-2 hover:bg-[#f4f7f5]"><X size={18}/></button></div>
          <div className="mt-3 grid gap-3"><Field label="Find an apprenticeship"><input ref={programmeSearchRef} className={fieldClass} placeholder="Search title, level or reference" value={search} onChange={e=>setSearch(e.target.value)}/></Field><Field label="Apprenticeship programme"><select aria-label="Apprenticeship programme" className={fieldClass} value={selected?.id??""} onChange={e=>selectStandard(c,e.target.value)}><option value="">{standardsLoading?"Loading standards…":"Select programme"}</option>{filteredStandards.map(s=><option key={s.id} value={s.id}>Level {s.level} · {s.title}</option>)}</select></Field>{search&&filteredStandards.length===0?<p className="text-xs text-lt-muted">No matching standards. Try a different search.</p>:null}
          <div className="lt-form-grid lt-finance-field-pair grid gap-3"><NumberField label="Learners" value={c.learners} onChange={v=>updateCohort(c.id,{learners:v})} min={1} max={10000}/><MonthField label="Start month" value={c.startMonth} onChange={v=>updateCohort(c.id,{startMonth:v,fundingChecked:false})}/><MoneyField label="Price per learner (£)" value={c.pricePence} onChange={v=>updateCohort(c.id,{pricePence:v})}/><NumberField label="Age at start" value={c.ageAtStart} onChange={v=>updateCohort(c.id,{ageAtStart:v,fundingChecked:false})} min={16} max={100}/></div>
          <p className="text-xs leading-5 text-lt-muted">{providers.length?`Available catalogue providers: ${[...new Set(providers)].join(", ")}`:"Confirm provider delivery before committing."} Use separate cohorts for different ages or start months.</p>
          <details className="rounded-lg border border-[#102c3d]/[0.08] p-3"><summary className="lt-disclosure cursor-pointer text-xs font-semibold">Programme details &amp; eligibility</summary><div className="lt-form-grid mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Cohort name"><input className={fieldClass} value={c.name} maxLength={100} onChange={e=>updateCohort(c.id,{name:e.target.value})}/></Field><Field label="Department"><input className={fieldClass} value={c.department} maxLength={100} onChange={e=>updateCohort(c.id,{department:e.target.value})}/></Field>
            <MoneyField label="Funding band (£)" value={c.bandPence} onChange={v=>updateCohort(c.id,{bandPence:v,fundingChecked:false})}/><NumberField label="Training months" value={c.durationMonths} onChange={v=>updateCohort(c.id,{durationMonths:v})} min={8} max={72}/><NumberField label="Assessment months" value={c.assessmentMonths} onChange={v=>updateCohort(c.id,{assessmentMonths:v})} min={0} max={12}/>
            <div className="lt-form-field sm:col-span-2"><p className="lt-label lt-field-label">Funding model</p><p className="rounded-lg border border-lt-accent/20 bg-[#f4f8f6] px-3 py-3 text-sm font-semibold text-lt-ink">Apprenticeship levy</p><p className="lt-field-hint">All cohorts are planned against the levy. When DAS funds run short, the forecast estimates government co-investment and any required employer contribution. Commercial training is not included.</p></div>
            <Field label="Verified age exception"><select className={fieldClass} value={c.exception} onChange={e=>updateCohort(c.id,{exception:e.target.value as PlannedCohort["exception"],fundingChecked:false})}><option value="none">None</option><option value="care-ehcp">Care leaver / EHC plan</option><option value="foundation-other">Other foundation exception</option></select></Field>
          </div><p className="mt-2 text-xs text-lt-muted">Price and duration default to the catalogue estimate when available; confirm with the provider.</p></details>
          <div className="grid gap-1"><label className="flex items-start gap-2 text-xs leading-5 text-lt-secondary"><input type="checkbox" disabled={!eligibility?.forecastable} checked={c.fundingChecked&&Boolean(eligibility?.forecastable)} onChange={e=>updateCohort(c.id,{fundingChecked:e.target.checked})}/> I have reviewed the official standard, provider availability and learner eligibility for this planned start.</label>{!eligibility?.forecastable?<p role="note" className="text-xs font-semibold leading-5 text-lt-risk">Excluded from forecast: {eligibility?.reason}. Choose a genuine approved standard and valid funding band.</p>:null}</div>
          <div className="rounded-xl bg-[#f1f7f4] p-3"><p className="text-xs font-semibold text-lt-muted">Proposed contract value</p><p className="mt-1 text-xl font-semibold tabular-nums">{gbp(c.pricePence*c.learners)}</p><p className="mt-2 text-xs leading-5 text-lt-secondary">{eligibility?.reason}. {eligibility?.forecastable ? `Illustrative levy-funded projection, with ${eligibility.shortfallRate}% co-investment only if the DAS funds run short, plus any agreed amount above the funding band. ${eligibility.eligible?"Review is recorded; provider must still confirm.":"Confirm eligibility before making funding decisions."}` : "No levy drawdown or employer contribution is modelled until programme and funding details are valid."}</p>{canPreview&&result&&committed?<p className="mt-2 text-xs font-semibold">Change vs saved plan: {gbp(result.cash-committed.cash)} employer cash · {unaged>0?"Unknown":gbp(committed.expiry-result.expiry)} modelled expiry avoided.</p>:null}</div>
          {!canPreview?<div className="text-xs leading-5 text-lt-muted" role="status"><p>Select a programme and enter valid dates, prices, age and duration to preview the change.</p>{c.standardId?draftErrors.map(error=><p key={error} className="mt-1 text-lt-risk">{error}</p>):null}</div>:null}
          <div className="flex gap-2"><button type="button" className={buttonClass+" flex-1"} disabled={!canPreview} onClick={acceptCohort}><Check size={15}/> {plan.cohorts.some(x=>x.id===c.id)?"Update cohort":"Add to plan"}</button><button type="button" className={subtleClass} onClick={()=>{setEditor(null);setSearch("");}}>Cancel</button></div>
        </div></section>:null}
        <section className={panelClass+" lt-finance-inputs"}><div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">Forecast inputs</h4><SlidersHorizontal size={15} className="text-lt-muted" aria-hidden="true"/></div><p className="mt-1 text-xs leading-5 text-lt-muted">Adjust the monthly assumptions to update the outlook.</p><div className="lt-form-grid lt-finance-field-pair mt-3 grid gap-3"><MoneyField label="Levy receipts (£/m)" value={plan.monthlyReceiptsPence} onChange={v=>patch({monthlyReceiptsPence:v})}/><MoneyField label="Existing payments (£/m)" value={plan.monthlyExistingPence} onChange={v=>{patch({monthlyExistingPence:v});setConfirmedCommitments(false);}}/></div><div className="lt-finance-actual-reference"><span>Last reported · {summary.latestMonth?monthLabel(summary.latestMonth):"No import"}</span><span>In <strong>{summary.latest?gbp(summary.latest.levyReceivedPence):"—"}</strong> · Spent <strong>{summary.latest?gbp(summary.latest.apprenticeshipSpendPence):"—"}</strong></span></div><button type="button" onClick={openAssumptions} className="lt-finance-text-action">All assumptions &amp; fund ages <ArrowUpRight size={14} aria-hidden="true"/></button></section>
        <section className={panelClass+" lt-finance-enrolments"}><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-base font-semibold">Planned enrolments</h3><p className="mt-1 text-xs text-lt-muted">{plan.cohorts.length? `${plan.cohorts.length} ${plan.cohorts.length===1?"cohort":"cohorts"} · ${plan.cohorts.reduce((n,item)=>n+item.learners,0)} starts`:"Build your investment plan"}</p></div><div className="flex flex-wrap gap-2"><button type="button" className={subtleClass} onClick={()=>openDisclosure(scenarioRef.current)}>Session plans</button>{plan.cohorts.length>0?<button type="button" className={buttonClass} onClick={newCohort} disabled={Boolean(editor)||plan.cohorts.length>=50}><Plus size={15}/> Add cohort</button>:null}</div></div>
          {plan.cohorts.length?<div className="lt-finance-cohort-list mt-3 grid gap-2">{plan.cohorts.map(item=><article key={item.id} className="flex items-start justify-between gap-2 rounded-lg border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{item.standardTitle||item.name}</p><p className="mt-1 text-xs text-lt-muted">{item.learners} starts · {monthLabel(item.startMonth)} · {gbp(item.pricePence*item.learners)}</p><p className="mt-1 text-xs font-medium text-lt-muted">{!cohortEligibility(item).forecastable ? `Excluded from levy forecast · ${cohortEligibility(item).reason}` : cohortEligibility(item).eligible ? "Levy impact forecast · user-reviewed assumptions" : "Indicative levy impact · eligibility needs checking"}</p></div><div className="flex shrink-0 gap-1"><button type="button" aria-label={`Edit ${item.name}`} title="Edit cohort" className="rounded-lg p-2 text-lt-accent hover:bg-white disabled:opacity-40" disabled={Boolean(editor)} onClick={()=>{setSearch("");setEditor({...item});requestAnimationFrame(()=>{programmeSearchRef.current?.focus({preventScroll:true});programmeSearchRef.current?.scrollIntoView({block:"nearest",behavior:scrollBehaviour()});});}}><Pencil size={15}/></button><button type="button" aria-label={`Remove ${item.name}`} title="Remove cohort" className="rounded-lg p-2 text-lt-risk hover:bg-white disabled:opacity-40" disabled={Boolean(editor)} onClick={()=>patch({cohorts:plan.cohorts.filter(x=>x.id!==item.id)})}><Trash2 size={15}/></button></div></article>)}</div>:!c?<div className="lt-finance-plan-empty"><p className="text-sm font-semibold">See what your levy could fund</p><p className="mt-1 text-xs leading-5 text-lt-muted">Add a programme, learner count and start month to see the impact alongside your existing commitments.</p><button type="button" className={buttonClass+" mt-3"} onClick={newCohort}><Plus size={15}/> Plan your first cohort</button></div>:null}
        </section>
        {excluded>0?<p role="status" data-testid="funding-pending-warning" className="rounded-lg border border-[#e6b74a]/30 bg-[#fffaf0] p-3 text-xs leading-5 text-lt-secondary">{excluded} {excluded===1?"cohort is":"cohorts are"} excluded from the DAS forecast until an approved standard and valid funding band are provided. No levy deductions or employer cash payments are assumed.</p>:null}
        {indicative>0?<p role="status" className="rounded-lg bg-[#f4f8f6] p-3 text-xs leading-5 text-lt-secondary">{indicative} {indicative===1?"cohort is":"cohorts are"} forecast as indicative levy-funded starts. Verify the standard, provider, band and learner eligibility before relying on these estimates.</p>:null}

      </div>
    </div>
    <section ref={assumptionRef} className={panelClass+" scroll-mt-24"}><button type="button" aria-expanded={assumptionsOpen} onClick={()=>setAssumptionsOpen(v=>!v)} className="flex w-full items-center justify-between gap-3 text-left"><span><strong className="text-sm">Assumptions &amp; funding evidence</strong><span className="mt-1 block text-xs text-lt-muted">Opening balance, fund ages, existing commitments and transfers</span></span><ChevronDown className={assumptionsOpen?"rotate-180":""} size={18}/></button>{assumptionsOpen?<div className="mt-4">
      <section className="border-t border-[#102c3d]/[0.07] py-4"><h3 className="text-lg font-semibold">Opening balance and future receipts</h3><p className="mt-1 text-xs leading-5 text-lt-muted">Use a confirmed month-end balance. Historical imports are only a starting estimate. Receipt estimates use up to three post-reform complete months; no 10% top-up is added.</p><div className="lt-form-grid mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><MonthField label="Closing balance month" value={plan.openingMonth} onChange={v=>{patch({openingMonth:v});setConfirmedOpening(false);}}/><MoneyField label="Opening levy balance (£)" value={plan.openingPence} onChange={v=>{patch({openingPence:v});setConfirmedOpening(false);}}/><MoneyField label="Future monthly receipts (£)" value={plan.monthlyReceiptsPence} onChange={v=>patch({monthlyReceiptsPence:v})}/></div><label className="mt-4 flex gap-2 text-xs font-semibold"><input type="checkbox" checked={confirmedOpening&&!evidenceChanged} onChange={e=>{setConfirmedOpening(e.target.checked);if(e.target.checked)setReviewedEvidence(evidenceKey);}}/> I have checked the opening balance against the latest DAS evidence.</label><button type="button" className={subtleClass+" mt-4"} onClick={applyImportedDasEvidence} disabled={Boolean(editor)||actualBalance===undefined}>Apply latest DAS evidence</button></section>
      <section className="border-t border-[#102c3d]/[0.07] py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold">Remaining funds by receipt month</h3><p className="text-xs leading-5 text-lt-muted">Enter actual unspent monthly funding amounts from your account. Older funds retain 24 months; funds from August 2026 have 12 months.</p></div><button type="button" className={subtleClass} disabled={plan.openingFunds.length>=48} onClick={()=>patch({openingFunds:[...plan.openingFunds,{receiptMonth:plan.openingMonth,amountPence:0}]})}><Plus size={15}/> Add fund month</button></div>
        {plan.openingFunds.map((f,i)=><div key={i} className="lt-form-grid lt-fund-month-row mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"><MonthField label="Receipt month" value={f.receiptMonth} onChange={v=>patch({openingFunds:plan.openingFunds.map((row,j)=>j===i?{...row,receiptMonth:v}:row)})}/><MoneyField label="Remaining amount (£)" value={f.amountPence} onChange={v=>patch({openingFunds:plan.openingFunds.map((row,j)=>j===i?{...row,amountPence:v}:row)})}/><div className="lt-form-field text-xs"><span className="lt-field-label text-lt-muted">Expiry month</span><p className="lt-field-control flex min-h-11 items-center font-medium">{/^20\d\d-(0[1-9]|1[0-2])$/.test(f.receiptMonth)?monthLabel(expiryMonth(f.receiptMonth)):"—"}</p></div><div className="lt-form-field"><span className="lt-field-label" aria-hidden="true"/><button type="button" aria-label="Remove fund month" className={subtleClass+" lt-field-control"} onClick={()=>patch({openingFunds:plan.openingFunds.filter((_,j)=>j!==i)})}><Trash2 size={15}/></button></div></div>)}
        <p className="mt-4 text-sm font-semibold">Unallocated opening balance: {gbp(plan.openingPence-plan.openingFunds.reduce((n,f)=>n+f.amountPence,0))}</p></section>
      <section className="border-t border-[#102c3d]/[0.07] py-4"><h3 className="text-lg font-semibold">Existing commitments and transfers</h3><p className="mt-1 text-xs leading-5 text-lt-muted">{liveLearners===null?"Workspace learner counts unavailable.":`Workspace contains ${liveLearners} active learner records and ${approvedApplications} approved applications.`} The initial commitment assumption is recent imported apprenticeship spend, not a sum of outstanding provider invoices. Confirm or replace it; do not include proposed cohorts twice.</p><div className="lt-form-grid mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><MoneyField label="Existing monthly eligible payments (£)" value={plan.monthlyExistingPence} onChange={v=>{patch({monthlyExistingPence:v});setConfirmedCommitments(false);}}/><NumberField label="Months existing payments continue" value={plan.existingMonths} min={0} max={48} onChange={v=>{patch({existingMonths:v});setConfirmedCommitments(false);}}/><Field label="Existing shortfall cash rate assumption"><select className={fieldClass} value={plan.existingShortfallRate} onChange={e=>{patch({existingShortfallRate:Number(e.target.value) as PlannerInputs["existingShortfallRate"]});setConfirmedCommitments(false);}}><option value={0}>0% — eligible waiver</option><option value={5}>5% — legacy starts estimate</option><option value={25}>25% — new adult starts estimate</option></select></Field><MoneyField label="Outgoing monthly transfer commitments (£)" value={plan.monthlyTransferPence} onChange={v=>{patch({monthlyTransferPence:v});setConfirmedCommitments(false);}}/><NumberField label="Months transfers continue" value={plan.transferMonths} min={0} max={48} onChange={v=>{patch({transferMonths:v});setConfirmedCommitments(false);}}/></div><p className="mt-3 text-xs leading-5 text-lt-muted">Transfers are paid before own apprenticeships. Annual transfer allowance, receiving-employer liability and mixed legacy co-investment rates require separate reconciliation. No incoming transfers are assumed.</p><label className="mt-4 flex gap-2 text-xs font-semibold"><input type="checkbox" checked={confirmedCommitments&&!evidenceChanged} onChange={e=>setConfirmedCommitments(e.target.checked)}/> I have reviewed existing payment and transfer assumptions.</label></section>

    </div>:null}</section>
    <details ref={scenarioRef} className={panelClass+" scroll-mt-24"}><summary className="lt-disclosure cursor-pointer text-sm font-semibold">Saved scenarios &amp; exports {saved.length?`(${saved.length})`:""}</summary><div className="mt-3"><p className="mt-1 text-xs leading-5 text-lt-muted">Save alternatives for this Finance session. Download and reload a plan file for later work; plans are not yet saved to the organisation database.</p><div className="mt-3 flex flex-wrap items-end gap-2"><Field label="Scenario name"><input className={fieldClass} value={scenarioName} maxLength={100} onChange={e=>setScenarioName(e.target.value)}/></Field><button type="button" className={buttonClass} disabled={!!editor||!!errors.length||!scenarioName.trim()||saved.length>=20} onClick={saveScenario}>Save session scenario</button><button type="button" className={subtleClass} disabled={!!editor||!!errors.length} onClick={()=>download("levytate-plan.json",JSON.stringify({ruleVersion:fundingRuleVersion,scenarioName,plan},null,2),"application/json")}><Download size={14}/> Export plan</button><label className={subtleClass+" cursor-pointer"}>Load plan file<input type="file" accept=".json,application/json" className="sr-only" onChange={e=>{const file=e.target.files?.[0];e.target.value="";void importPlan(file);}}/></label></div>{message?<p role="status" className="mt-2 text-xs text-lt-accent">{message}</p>:null}<div className="mt-4 grid gap-2">{saved.map(s=>{const f=forecastLevy(s.input);return <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f8fbfa] p-3 text-xs"><div><p className="font-semibold">{s.name}</p><p className="mt-1">Closing {gbp(f.closing)} · Modelled expiry {gbp(f.expiry)} · Cash {gbp(f.cash)}</p></div><div className="flex gap-2"><button type="button" className={subtleClass} onClick={()=>{if(editor&&!window.confirm("Discard the unsaved cohort edit?"))return;planWasEdited.current=true;setPlan(structuredClone(s.input));setDemoLoaded(false);demoCustomised.current=false;setScenarioName(s.name);setConfirmedOpening(false);setConfirmedCommitments(false);setReviewedEvidence(evidenceKey);setEditor(null);}}>Load</button><button type="button" aria-label="Remove scenario" className={subtleClass} onClick={()=>setSaved(a=>a.filter(x=>x.id!==s.id))}><Trash2 size={14}/></button></div></div>;})}</div></div></details>

    {actuals?<details ref={historyRef} className={panelClass+" scroll-mt-24"} data-testid="historical-das-evidence"><summary className="lt-disclosure cursor-pointer text-sm font-semibold">DAS reporting &amp; transaction history <span className="ml-2 text-xs font-normal text-lt-muted">{summary.latestMonth?monthLabel(summary.latestMonth):"No import yet"}</span></summary><div className="mt-4">{actuals}</div></details>:null}
    <details className={panelClass}><summary className="lt-disclosure cursor-pointer text-sm font-semibold">Funding rules and calculation method</summary><div className="mt-3 grid gap-2 text-xs leading-5 text-lt-muted"><p><CalendarDays size={14} className="mr-1 inline"/> England levy payer model · {fundingRuleVersion}.</p><p>Monthly payment model: 80% of eligible price over training, 20% at completion, one-month payment lag assumption, FIFO use before expiry in each month. Negotiated amounts above the funding band are shown as separate employer contributions and estimated across training months. No VAT, payroll costs, incentives, units or individual ILR adjustments included.</p><p>Use separate cohorts for different ages, start dates, negotiated prices and eligibility circumstances. Verify all eligibility with providers and the applicable rules; standards withdrawn from government funding are excluded from this levy forecast. Future starts after July 2027 are provisional.</p>{Object.entries(fundingSources).map(([key,url])=><a key={key} href={url} target="_blank" rel="noreferrer" className="font-semibold text-lt-accent underline">{key==="policy"?"Apprenticeship funding policy":key==="technical"?"Technical funding guide":key==="reforms"?"Growth and Skills Levy reforms":"2026/27 funding rules"}</a>)}</div></details>

  </div>;
}
