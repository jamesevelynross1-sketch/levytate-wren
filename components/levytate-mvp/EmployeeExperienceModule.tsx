"use client";

import { CheckCircle2, Clock3, FileText, GraduationCap, HeartHandshake, LockKeyhole, MessageCircle, ShieldCheck } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { getApprenticeshipStandard } from "@/lib/levytate/domain";
import {
  applicationOwnerForStatus,
  buildApplicationHistoryEntry,
  createMvpId,
  nowIso,
  type MvpApplication,
  type MvpEmployee,
  type MvpEmployeeDevelopmentProfile,
  type MvpPathwayMapping,
  type MvpRole,
  type MvpWorkspaceData,
} from "@/lib/levytate/mvp/workspace";
import { managerName } from "@/lib/levytate/mvp/workspace-insights";
import { closedApplicationOutcome, personalApplicationHistory, personalApplicationRecord } from "@/lib/levytate/mvp/personal-application-history";
import { useMvpWorkspace } from "@/components/levytate-mvp/MvpWorkspaceStore";
import {
  FormGrid,
  FormTextArea,
  MvpPanel,
  StatusBadge,
} from "@/components/levytate-mvp/MvpUi";
import { statusTone } from "@/components/levytate-mvp/module-utils";
import { EmployeeEligibilityPanel } from "@/components/levytate-mvp/EmployeeEligibilityPanel";
import { PersonalProgrammeDiscovery } from "@/components/levytate-mvp/PersonalProgrammeDiscovery";
import { ownDevelopmentPerson } from "@/lib/levytate/mvp/programme-discovery";
import { ClientMutationRecovery } from "@/components/levytate-mvp/ClientMutationRecovery";
import { EmployeeGettingStarted } from "@/components/levytate-mvp/RoleGettingStarted";

type EmployeeModuleTarget = "Home" | "My Programme" | "My Application" | "My Support" | "Copilot" | "Knowledge";

type EmployeeContext = {
  employee: MvpEmployee | null;
  role: MvpRole | null;
  profile: MvpEmployeeDevelopmentProfile | null;
  application: MvpApplication | null;
  mapping: MvpPathwayMapping | null;
  programmeAvailable: boolean;
  standardTitle: string;
  standardLevel: string;
  programmeName: string;
  providerName: string;
};

const employeeQuestions = {
  reason: "Why are you interested in this programme?",
  careerGoal: "How could it help your current role or future development?",
  supportRequired: "What support will you need from your manager?",
  managerNote: "Is there anything your manager should know before reviewing the application?",
};

const applicationStages = [
  "Not started",
  "Draft",
  "Submitted",
  "Manager review",
  "More information requested",
  "Manager approved",
  "Apprenticeship Lead review",
  "Approved for enrolment",
  "Declined",
] as const;

type EmployeeApplicationState =
  | "none"
  | "draft"
  | "manager-review"
  | "more-info"
  | "manager-approved"
  | "lead-review"
  | "approved-enrolment"
  | "declined"
  | "completed"
  | "withdrawn"
  | "cancelled";

type EmployeeActionSummary = {
  primaryLabel: string;
  target: EmployeeModuleTarget;
  heading: string;
  copy: string;
  owner: string;
};

export function EmployeeHomeModule({ onNavigate }: { onNavigate: (target: EmployeeModuleTarget) => void }) {
  const { data, meta } = useMvpWorkspace();
  const context = useEmployeeContext(data);
  const nextAction = nextEmployeeAction(context, data);
  const closed = closedApplicationOutcome(context.application);
  const gettingStarted = <EmployeeGettingStarted employee={context.employee} managerLabel={context.employee ? managerName(data, context.employee) : "Manager not assigned"} programmeAvailable={context.programmeAvailable} hasApplication={Boolean(context.application)} configurableWorkflow={Boolean(meta?.applicationWorkflowPublished || context.application?.workflow)} onNavigate={onNavigate} />;

  if (!context.employee) return <div className="grid gap-5"><EmployeeSetupNotice />{gettingStarted}</div>;

  return (
    <div className="grid gap-5">
      <section className="lt-hero p-5 sm:p-6">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="max-w-3xl"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8fe0d2]">Your next step</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em]">{nextAction.heading}</h2><p className="mt-2 text-sm leading-6 text-white/68">{nextAction.copy}</p><p className="mt-3 text-xs font-semibold text-white/52">Next owner: {nextAction.owner}</p></div>
          <button type="button" onClick={() => onNavigate(nextAction.target)} className="lt-button lt-hero-action">{nextAction.primaryLabel}</button>
        </div>
      </section>

      {gettingStarted}

      <section className="lt-panel p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-lt-accent">Your journey</p><h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-lt-ink">Good to see you, {firstName(context.employee.name)}.</h2></div><button type="button" onClick={() => onNavigate("Copilot")} className="lt-button lt-secondary self-start">Ask LevyTate Copilot</button></div>
        <div className="mt-5 grid gap-3 md:grid-cols-3"><EmployeeSummaryTile label={closed ? "Recorded programme" : "Recommended programme"} value={context.programmeName} /><EmployeeSummaryTile label={closed ? "Latest application" : "Current application"} value={employeeStatusLabel(context.application)} /><EmployeeSummaryTile label="Line manager" value={managerName(data, context.employee)} /></div>
        {context.application ? <div className="mt-5 border-t border-[#102c3d]/[0.07] pt-5"><ApplicationProgress application={context.application} compact /></div> : null}
        {closed ? <button type="button" onClick={() => onNavigate("My Application")} className="lt-button lt-secondary mt-4">View application record</button> : null}
      </section>

      {meta?.storageMode === "supabase" ? data.learnerRecords.filter((record) => record.employeeId === context.employee?.id && record.recordStatus === "Active" && record.lifecycleStatus === "pre_enrolment").map((record) => <EmployeeEligibilityPanel key={record.id} learnerId={record.id} />) : null}

      {meta?.pastoralSupportEnabled ? <section className="rounded-2xl border border-[#159b8f]/15 bg-[#eef8f4] p-5 sm:p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-lt-accent shadow-sm"><HeartHandshake size={19} aria-hidden="true" /></span><div><h2 className="text-sm font-semibold text-lt-ink">Need some support with your apprenticeship?</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-lt-muted">Talk something through privately with My Support, or go directly to an approved human support contact. Nothing is shared unless you choose to send a separate request.</p></div></div><button type="button" onClick={() => onNavigate("My Support")} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#102c3d] px-4 text-xs font-semibold text-white">Open My Support<ChevronRightIcon /></button></div></section> : null}
    </div>
  );
}

function ChevronRightIcon() {
  return <span aria-hidden="true">→</span>;
}

export function EmployeeProgrammeModule({ onNavigate }: { onNavigate: (target: EmployeeModuleTarget) => void }) {
  const { data, meta } = useMvpWorkspace();
  const context = useEmployeeContext(data);
  const standard = context.mapping ? getApprenticeshipStandard(context.mapping.apprenticeshipStandardId) : null;
  const capabilities = [
    ...(context.profile?.futureCapabilities ?? []),
    ...(context.profile?.dataOpportunities ?? []),
    ...(context.profile?.aiOpportunities ?? []),
    ...(context.profile?.automationOpportunities ?? []),
  ].filter(Boolean).slice(0, 8);

  if (meta?.storageMode === "supabase") return <PersonalProgrammeDiscovery onNavigate={onNavigate} />;
  if (!context.employee) return <EmployeeSetupNotice />;
  if (!context.application && !context.programmeAvailable) return <EmployeeProgrammeUnavailable onNavigate={onNavigate} />;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <MvpPanel title={context.programmeName} eyebrow="My programme">
        <div className="grid gap-5">
          <div className="rounded-xl border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-lt-ink">{context.standardTitle}</p>
                <p className="mt-1 text-sm leading-6 text-lt-muted">
                  Suggested for your role as {context.employee.jobTitle}. This page explains what the programme involves and what you need to do next.
                </p>
              </div>
              <StatusBadge tone="green">{context.providerName}</StatusBadge>
            </div>
          </div>

          <section className="grid gap-4 lg:grid-cols-2">
            <InfoBlock title="Why it is relevant" copy={context.mapping?.businessRationale || "This programme is mapped to your assigned role and development profile."} />
            <InfoBlock title="Skills you will build" copy={capabilities.length ? capabilities.join(", ") : "Role capability, confidence and progression readiness."} />
            <InfoBlock title="Expected outcomes" copy="Clearer evidence of capability, stronger workplace contribution and a structured route into future responsibilities." />
            <InfoBlock title="Delivery and commitment" copy={`${deliveryForProgramme(data, context.mapping)}. Typical duration ${standard?.typicalDuration ?? "to be confirmed"}. Time commitment will be agreed with your manager before enrolment.`} />
          </section>

          <details className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-4">
            <summary className="cursor-pointer text-sm font-semibold text-lt-ink">Funding and programme details</summary>
            <div className="mt-4 grid gap-3 text-sm leading-6 text-lt-muted sm:grid-cols-2">
              <p><span className="font-semibold text-lt-ink">Level:</span> {context.standardLevel}</p>
              <p><span className="font-semibold text-lt-ink">Funding route:</span> {context.mapping?.fundingRoute ?? "Potentially funded through levy/co-investment"}</p>
              <p><span className="font-semibold text-lt-ink">Reference:</span> {standard?.referenceCode ?? "To confirm"}</p>
              <p><span className="font-semibold text-lt-ink">Route:</span> {standard?.occupationalRoute ?? "To confirm"}</p>
            </div>
          </details>

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => onNavigate("My Application")} className="inline-flex h-10 items-center justify-center rounded-full bg-[#102c3d] px-5 text-xs font-semibold text-white">
              Open my application
            </button>
            <button type="button" onClick={() => onNavigate("Copilot")} className="inline-flex h-10 items-center justify-center rounded-full bg-white px-5 text-xs font-semibold text-lt-secondary ring-1 ring-[#102c3d]/[0.1]">
              Ask about this programme
            </button>
          </div>
        </div>
      </MvpPanel>

      <aside className="grid gap-4 content-start">
        <SideCard icon={GraduationCap} title="What you need to do" copy="Review the programme, complete your application answers and speak with your manager about support and workload." />
        <SideCard icon={ShieldCheck} title="Employer support" copy={meta?.applicationWorkflowPublished ? "Your application will follow your organisation's configured approval workflow before provider handoff." : "Your manager and apprenticeship lead will review fit, work impact and readiness before any enrolment."} />
      </aside>
    </div>
  );
}

export function EmployeeApplicationModule({ onNavigate }: { onNavigate: (target: string) => void }) {
  const { data, saveApplication, meta } = useMvpWorkspace();
  const context = useEmployeeContext(data);
  const existing = context.application;
  const closed = closedApplicationOutcome(existing);
  const state = employeeApplicationState(existing);
  const editable = state === "none" || state === "draft" || state === "more-info";
  const configurableWorkflow = meta?.applicationWorkflowPublished === true;
  const stateContent = applicationStateContent(context, data, configurableWorkflow);
  const [draft, setDraft] = useState(() => buildEmployeeDraft(context, existing));
  const [formOpen, setFormOpen] = useState(() => state === "draft" || state === "more-info");
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef<MvpApplication | null>(null);
  const working = useRef(false);
  const [uncertain, setUncertain] = useState(false);

  if (!context.employee) return <EmployeeSetupNotice />;

  if (!existing && !context.programmeAvailable) {
    return (
      <MvpPanel title="My application" eyebrow="Employee workflow">
        <div className="rounded-xl border border-dashed border-[#102c3d]/[0.14] bg-white p-6 text-center">
          <GraduationCap className="mx-auto text-lt-accent" size={24} aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold text-lt-ink">Your organisation has not published any apprenticeship programmes yet.</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-lt-muted">When an Apprenticeship Lead publishes a programme that is relevant to your role, you will be able to review it and start an application here.</p>
        </div>
      </MvpPanel>
    );
  }

  const primaryAction = stateContent.primaryAction;
  const showReadOnly = existing && !editable;
  const showForm = editable && (formOpen || state === "draft" || state === "more-info");
  const manager = managerName(data, context.employee);

  async function save(status: MvpApplication["status"], note: string) {
    if (working.current || pending.current || !context.employee || (!existing && !context.mapping)) return;
    if (!editable) {
      setError("Your submitted answers are locked. You can edit them only if your manager requests more information.");
      return;
    }
    if (status !== "Draft" && (!draft.reason.trim() || !draft.careerGoal.trim() || !draft.supportRequired.trim())) {
      setError("Please complete the first three questions before submitting.");
      return;
    }
    const now = nowIso();
    const next: MvpApplication = {
      ...(existing ?? {
        id: createMvpId("application"),
        employeeId: context.employee.id,
        apprenticeshipStandardId: context.mapping!.apprenticeshipStandardId,
        submittedAt: now,
        history: [],
      }),
      employeeId: context.employee.id,
      apprenticeshipStandardId: existing?.apprenticeshipStandardId ?? context.mapping!.apprenticeshipStandardId,
      status,
      currentOwner: applicationOwnerForStatus(status),
      reason: draft.reason,
      careerGoal: draft.careerGoal,
      supportRequired: draft.supportRequired,
      managerNote: draft.managerNote,
      submittedAt: status === "Draft" ? existing?.submittedAt ?? now : existing?.submittedAt || now,
      updatedAt: now,
      history: [
        ...(existing?.history ?? []),
        buildApplicationHistoryEntry(status, note, now),
      ],
    };
    pending.current = next;
    await sendPending();
  }

  async function sendPending() {
    if (working.current || !pending.current) return;
    const original = pending.current;
    working.current = true;
    setSaving(true);
    setError("");
    setSavedMessage("");
    try {
      const result = await saveApplication(original);
      if (!result.ok) throw new Error(result.message);
      pending.current = null;
      setUncertain(false);
      setSavedMessage(original.status === "Draft" ? "Draft saved." : configurableWorkflow ? "Application submitted to your organisation's approval workflow." : "Application submitted to your line manager.");
      if (original.status !== "Draft") setFormOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The application update could not be confirmed.");
      setUncertain(true);
    } finally {
      working.current = false;
      setSaving(false);
    }
  }

  function onSaveDraft(event: FormEvent) {
    event.preventDefault();
    void save("Draft", "Employee saved an application draft.");
  }

  function submitCurrent() {
    void save("Submitted to Line Manager", existing?.status === "More information requested" ? "Employee responded to the information request and resubmitted." : configurableWorkflow ? "Employee submitted the application." : "Employee submitted the application to line manager.");
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
      <MvpPanel title="My application" eyebrow="Employee workflow">
        <div className="grid gap-5">
          <ApplicationStateHero
            title={stateContent.title}
            copy={stateContent.copy}
            supportingCopy={stateContent.supportingCopy}
            tone={stateContent.tone}
            icon={stateContent.icon}
            status={existing?.status ?? "Not started"}
          />

          <section className="rounded-xl border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-4">
            <div className="grid gap-3 md:grid-cols-2">
              <ReadonlyField label="Programme" value={context.programmeName} />
              <ReadonlyField label="Provider" value={context.providerName} />
              <ReadonlyField label="Current owner" value={stateContent.owner} />
              <ReadonlyField label="Latest update" value={existing ? formatDate(existing.updatedAt) : "Not started"} />
            </div>
          </section>

          {state === "more-info" && existing ? (
            <ManagerRequestPanel application={existing} manager={manager} />
          ) : null}

          {state === "approved-enrolment" && existing ? (
            <EnrolmentNextSteps context={context} data={data} />
          ) : null}

          {state === "declined" && existing ? (
            <DeclinedFeedback application={existing} />
          ) : null}

          {!showForm && !showReadOnly ? (
            <ActionCard
              title="You have not started an application yet."
              copy={configurableWorkflow ? "Start when you are ready. You can save a draft before submitting it to your organisation's approval workflow." : "Start when you are ready. You can save a draft before anything is sent to your line manager."}
              primaryLabel={primaryAction}
              onPrimary={() => setFormOpen(true)}
              secondaryLabel="View programme"
              onSecondary={() => onNavigate("My Programme")}
            />
          ) : null}

          {showReadOnly && existing ? (
            <SubmittedAnswerSummary application={existing} context={context} data={data} />
          ) : null}
          {closed ? <ActionCard title="Continue your development" copy="This application stays closed. Explore published programmes to start a separate application when you are ready." primaryLabel="Explore programmes" onPrimary={() => onNavigate("My Programme")} /> : null}

          {showForm ? (
            <form onSubmit={onSaveDraft}><fieldset disabled={saving || uncertain} className="min-w-0">
              <div className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-4">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-lt-ink">{state === "more-info" ? "Provide requested information" : state === "draft" ? "Continue application" : "Start application"}</p>
                    <p className="mt-1 text-xs leading-5 text-lt-muted">{configurableWorkflow ? "You can save this as a draft. The approval workflow begins only when you submit it." : <>You can save this as a draft. It will not be sent to {manager} until you submit it.</>}</p>
                  </div>
                  <StatusBadge tone={state === "more-info" ? "yellow" : "blue"}>{state === "more-info" ? "Reopened" : existing?.status ?? "Not started"}</StatusBadge>
                </div>
                <FormGrid>
                  <ReadonlyField label="Selected apprenticeship" value={context.programmeName} />
                  <ReadonlyField label="Current role" value={context.employee.jobTitle} />
                  <ReadonlyField label="Site" value={context.employee.site || "Site to confirm"} />
                  <ReadonlyField label="Department" value={context.employee.department || "Department to confirm"} />
                  <ReadonlyField label="Line manager" value={manager} />
                  <ReadonlyField label="Current status" value={existing?.status ?? "Not started"} />
                  <FormTextArea wide label={employeeQuestions.reason} value={draft.reason} onChange={(value) => setDraft({ ...draft, reason: value })} rows={4} />
                  <FormTextArea wide label={employeeQuestions.careerGoal} value={draft.careerGoal} onChange={(value) => setDraft({ ...draft, careerGoal: value })} rows={4} />
                  <FormTextArea wide label={employeeQuestions.supportRequired} value={draft.supportRequired} onChange={(value) => setDraft({ ...draft, supportRequired: value })} rows={3} />
                  <FormTextArea wide label={employeeQuestions.managerNote} value={draft.managerNote} onChange={(value) => setDraft({ ...draft, managerNote: value })} rows={3} />
                </FormGrid>
              </div>

              <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className={`text-xs font-semibold ${error ? "text-lt-risk" : "text-lt-muted"}`}>{error || savedMessage || "Save a draft or submit when the first three answers are complete."}</p>
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="submit" disabled={saving} className="h-10 rounded-full bg-white px-4 text-xs font-semibold text-lt-muted ring-1 ring-[#102c3d]/[0.1] disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button>
                  <button type="button" disabled={saving} onClick={submitCurrent} className="h-10 rounded-full bg-[#102c3d] px-5 text-xs font-semibold text-white disabled:opacity-50">
                    {saving ? "Submitting…" : state === "more-info" ? "Respond and resubmit" : configurableWorkflow ? "Submit application" : "Submit to line manager"}
                  </button>
                </div>
              </div>
            </fieldset></form>
          ) : null}
          <ClientMutationRecovery mutation={{ pending: uncertain, working: saving, error, retry: () => { void sendPending(); } }} />
        </div>
      </MvpPanel>

      <aside className="grid gap-4 content-start">
        {existing ? <ApplicationProgress application={existing} /> : <ApplicationProgress application={null} />}
        <SideCard icon={MessageCircle} title="Need help?" copy={closed ? "Ask Copilot about your recorded feedback or discuss future development with your manager." : "Use Copilot to prepare clearer answers before you submit, or ask your manager what support would be realistic."} />
      </aside>
    </div>
  );
}

function useEmployeeContext(data: MvpWorkspaceData): EmployeeContext {
  const { meta } = useMvpWorkspace();
  return useMemo(() => buildEmployeeContext(data, meta?.storageMode === "supabase" ? meta.userEmail : undefined), [data, meta?.storageMode, meta?.userEmail]);
}

function buildEmployeeContext(data: MvpWorkspaceData, email?: string): EmployeeContext {
  const employee = email === undefined ? data.employees.find((item) => item.status === "Active") ?? data.employees[0] ?? null : ownDevelopmentPerson(data, email);
  const role = data.roles.find((item) => item.id === employee?.roleId) ?? null;
  const profile = data.employeeDevelopmentProfiles.find((item) => item.employeeId === employee?.id) ?? null;
  const application = employee ? personalApplicationRecord(data, employee.id) : null;
  const mappings = role ? [...role.pathwayMappings].sort((left, right) => left.priority - right.priority) : [];
  const activeProgrammeIds = new Set(data.organisationProgrammes.filter((item) => item.status === "Active").map((item) => item.programmeId));
  const availableProgrammeForMapping = (candidate: MvpPathwayMapping) => data.providerProgrammes.find((item) =>
    activeProgrammeIds.has(item.id) && (item.linkedStandardId === candidate.apprenticeshipStandardId || item.linkedStandardIds.includes(candidate.apprenticeshipStandardId))
  ) ?? null;
  const mapping = application
    ? mappings.find((item) => item.apprenticeshipStandardId === application.apprenticeshipStandardId) ?? null
    : mappings.find((item) => availableProgrammeForMapping(item)) ?? null;
  const standard = application ? getApprenticeshipStandard(application.apprenticeshipStandardId) : mapping ? getApprenticeshipStandard(mapping.apprenticeshipStandardId) : null;
  const programme = !application && mapping ? availableProgrammeForMapping(mapping) : null;
  const recordedLearner = application ? data.learnerRecords.find((record) => record.applicationId === application.id && record.employeeId === employee?.id) : null;
  const recordedProgramme = recordedLearner ? data.providerProgrammes.find((item) => item.id === recordedLearner.programmeId && item.providerId === recordedLearner.providerId) : null;
  const recordedProvider = recordedLearner ? data.providers.find((item) => item.providerId === recordedLearner.providerId) : null;

  return {
    employee,
    role,
    profile,
    application,
    mapping,
    programmeAvailable: Boolean(programme && activeProgrammeIds.has(programme.id)),
    standardTitle: standard?.title ?? mapping?.apprenticeshipStandardId ?? "Programme to confirm",
    standardLevel: standard?.level ? `Level ${standard.level}` : "Level to confirm",
    programmeName: application ? recordedProgramme?.programmeName || standard?.title || "Recorded apprenticeship application" : programme?.programmeName ?? "No published programme",
    providerName: application ? recordedProvider?.providerName || (recordedLearner?.providerId ? "Provider no longer in the current catalogue" : "Not confirmed for this application") : providerLabel(data, programme?.providerId),
  };
}

function EmployeeProgrammeUnavailable({ onNavigate }: { onNavigate: (target: EmployeeModuleTarget) => void }) {
  return (
    <MvpPanel title="My programme" eyebrow="Employee workspace">
      <div className="rounded-xl border border-dashed border-[#102c3d]/[0.14] bg-white p-6 text-center">
        <GraduationCap className="mx-auto text-lt-accent" size={24} aria-hidden="true" />
        <h2 className="mt-4 text-xl font-semibold text-lt-ink">Your organisation has not published any apprenticeship programmes yet.</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-lt-muted">Your Apprenticeship Lead manages the programmes available to employees.</p>
        <button type="button" onClick={() => onNavigate("Copilot")} className="mt-5 min-h-11 rounded-full bg-[#102c3d] px-5 text-xs font-semibold text-white">Ask LevyTate Copilot</button>
      </div>
    </MvpPanel>
  );
}

function buildEmployeeDraft(context: EmployeeContext, existing: MvpApplication | null): Pick<MvpApplication, "reason" | "careerGoal" | "supportRequired" | "managerNote"> {
  return {
    reason: existing?.reason ?? "",
    careerGoal: existing?.careerGoal ?? context.profile?.futureCapabilities?.[0] ?? "",
    supportRequired: existing?.supportRequired ?? "",
    managerNote: existing?.managerNote ?? "",
  };
}

function EmployeeSetupNotice() {
  return (
    <MvpPanel title="Employee setup required" eyebrow="Employee workspace">
      <p className="text-sm leading-6 text-lt-muted">Your account is not linked to an active employee record yet. Please contact your apprenticeship lead.</p>
    </MvpPanel>
  );
}

function EmployeeSummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-[96px] rounded-xl border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-muted">{label}</p>
      <p className="mt-2 text-sm font-semibold leading-5 text-lt-ink">{value}</p>
    </div>
  );
}

function InfoBlock({ title, copy }: { title: string; copy: string }) {
  return (
    <article className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-4">
      <p className="text-sm font-semibold text-lt-ink">{title}</p>
      <p className="mt-2 text-sm leading-6 text-lt-muted">{copy}</p>
    </article>
  );
}

function SideCard({ icon: Icon, title, copy }: { icon: LucideIcon; title: string; copy: string }) {
  return (
    <article className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-5 shadow-[0_14px_34px_rgba(16,44,61,0.045)]">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e9f7f2] text-lt-accent">
          <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-lt-ink">{title}</p>
          <p className="mt-1 text-sm leading-6 text-lt-muted">{copy}</p>
        </div>
      </div>
    </article>
  );
}

function ApplicationStateHero({
  title,
  copy,
  supportingCopy,
  status,
  tone,
  icon: Icon,
}: {
  title: string;
  copy: string;
  supportingCopy: string;
  status: string;
  tone: "blue" | "green" | "yellow" | "red" | "neutral";
  icon: LucideIcon;
}) {
  const toneStyles = {
    blue: "border-[#159b8f]/15 bg-[#edf7f3] text-lt-accent",
    green: "border-[#159b8f]/15 bg-[#edf7f3] text-lt-accent",
    yellow: "border-[#d8a900]/20 bg-[#fff9dc] text-[#8d6f00]",
    red: "border-[#b13b51]/15 bg-[#fff0f2] text-lt-risk",
    neutral: "border-[#102c3d]/[0.07] bg-[#f8fbfa] text-lt-ink",
  }[tone];

  return (
    <section className={`rounded-xl border p-5 ${toneStyles}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/70 text-current ring-1 ring-current/10">
            <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-base font-semibold tracking-[-0.01em] text-lt-ink">{title}</p>
            <p className="mt-1 text-sm leading-6 text-lt-muted">{copy}</p>
            {supportingCopy ? <p className="mt-2 text-xs font-semibold leading-5 text-lt-muted">{supportingCopy}</p> : null}
          </div>
        </div>
        <StatusBadge tone={statusToneFromState(tone)}>{status}</StatusBadge>
      </div>
    </section>
  );
}

function ActionCard({
  title,
  copy,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  copy: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <section className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-5 shadow-[0_14px_34px_rgba(16,44,61,0.04)]">
      <p className="text-sm font-semibold text-lt-ink">{title}</p>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-lt-muted">{copy}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onPrimary} className="h-10 rounded-full bg-[#102c3d] px-5 text-xs font-semibold text-white">
          {primaryLabel}
        </button>
        {secondaryLabel && onSecondary ? (
          <button type="button" onClick={onSecondary} className="h-10 rounded-full bg-white px-4 text-xs font-semibold text-lt-muted ring-1 ring-[#102c3d]/[0.1]">
            {secondaryLabel}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function ManagerRequestPanel({ application, manager }: { application: MvpApplication; manager: string }) {
  const latest = latestHistory(application);
  return (
    <section className="rounded-xl border border-[#d8a900]/20 bg-[#fff9dc] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-lt-ink">{manager} has requested more information</p>
          <p className="mt-1 text-sm leading-6 text-lt-muted">{latest?.note || application.managerNote || "Please add the requested detail before your manager reviews this again."}</p>
        </div>
        <StatusBadge tone="yellow">Reopened section</StatusBadge>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <ReadonlyField label="Requested date" value={formatDate(latest?.createdAt ?? application.updatedAt)} />
        <ReadonlyField label="Affected section" value="Application evidence" />
        <ReadonlyField label="Current owner" value="You" />
      </div>
    </section>
  );
}

function SubmittedAnswerSummary({ application, context, data }: { application: MvpApplication; context: EmployeeContext; data: MvpWorkspaceData }) {
  const closed = closedApplicationOutcome(application);
  return (
    <section className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-5 shadow-[0_14px_34px_rgba(16,44,61,0.04)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lt-accent">{closed ? "Recorded answers" : "Submitted version"}</p>
          <h3 className="mt-1 text-base font-semibold tracking-[-0.01em] text-lt-ink">{context.programmeName}</h3>
          <p className="mt-1 text-sm leading-6 text-lt-muted">
            {closed ? "This application record is read-only. Any future application starts separately." : <>These answers are locked while the application is with {applicationOwnerLabel(application, context, data)}.</>}
          </p>
        </div>
        <StatusBadge tone={statusTone(application.status)}>{application.status}</StatusBadge>
      </div>

      <div className="mt-4 grid gap-3">
        {answerRows(application).map((row) => (
          <article key={row.label} className="rounded-xl border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-muted">{row.label}</p>
            <p className="mt-2 text-sm leading-6 text-lt-muted">{row.value || "No answer recorded."}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function EnrolmentNextSteps({ context, data }: { context: EmployeeContext; data: MvpWorkspaceData }) {
  const enrolment = context.application ? data.enrolments.find((item) => item.applicationId === context.application?.id) : null;
  return (
    <section className="rounded-xl border border-[#159b8f]/15 bg-[#edf7f3] p-4">
      <p className="text-sm font-semibold text-lt-ink">Enrolment next steps</p>
      <p className="mt-1 text-sm leading-6 text-lt-muted">
        Your application is approved. The apprenticeship lead will prepare the provider introduction and confirm the enrolment plan.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <ReadonlyField label="Programme" value={context.programmeName} />
        <ReadonlyField label="Approved delivery partner" value={context.providerName} />
        <ReadonlyField label="Indicative start" value={enrolment?.startDate ? formatDate(enrolment.startDate) : "To be confirmed"} />
        <ReadonlyField label="Enrolment status" value={enrolment?.status ?? "Ready for provider"} />
      </div>
    </section>
  );
}

function DeclinedFeedback({ application }: { application: MvpApplication }) {
  const latest = latestHistory(application);
  return (
    <section className="rounded-xl border border-[#b13b51]/15 bg-[#fff0f2] p-4">
      <p className="text-sm font-semibold text-lt-ink">Decision feedback</p>
      <p className="mt-1 text-sm leading-6 text-lt-muted">{latest?.note || application.managerNote || "The decision note will appear here when available."}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <ReadonlyField label="Decision maker" value={closedApplicationOutcome(application)?.decisionMaker || "Recorded reviewer"} />
        <ReadonlyField label="Decision date" value={formatDate(latest?.createdAt ?? application.updatedAt)} />
        <ReadonlyField label="Next step" value="Review feedback" />
      </div>
    </section>
  );
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="lt-form-field grid min-w-0 gap-1.5 text-xs font-semibold text-lt-muted">
      <span className="lt-field-label">{label}</span>
      <div className="lt-field-control min-h-11 rounded-lg border border-lt-border bg-lt-soft px-3 py-2.5 text-sm font-medium leading-5 text-lt-ink">
        {value}
      </div>
    </div>
  );
}

function ApplicationProgress({ application, compact = false }: { application: MvpApplication | null; compact?: boolean }) {
  const closed = closedApplicationOutcome(application);
  if (closed && application) return <ClosedApplicationHistory application={application} label={closed.label} compact={compact} />;
  const rows = timelineRows(application);
  const configuredStep = application?.workflow?.version.steps.find((step) => step.id === application.workflow?.instance.currentStepId);
  const current = application?.workflow?.instance.state === "needs_information" ? "More information requested" : configuredStep?.label ?? applicationStage(application);

  return (
    <section className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-5 shadow-[0_14px_34px_rgba(16,44,61,0.04)]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-lt-ink">Application timeline</p>
        <StatusBadge tone={application ? statusTone(application.status) : "neutral"}>{current}</StatusBadge>
      </div>
      <div className={`mt-4 grid gap-2 ${compact ? "sm:grid-cols-3" : ""}`}>
        {rows.map((row) => {
          return (
            <div key={row.stage} className="flex items-center gap-2">
              <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${
                row.kind === "complete"
                  ? "bg-[#159b8f] text-white"
                  : row.kind === "current"
                    ? "bg-[#102c3d] text-white"
                    : row.kind === "declined"
                      ? "bg-[#b13b51] text-white"
                      : "bg-[#102c3d]/10 text-lt-muted"
              }`}>
                {row.kind === "complete" ? <CheckCircle2 size={10} strokeWidth={2.2} aria-hidden="true" /> : row.kind === "current" ? <Clock3 size={10} strokeWidth={2.2} aria-hidden="true" /> : null}
              </span>
              <span className={`text-xs font-semibold ${
                row.kind === "future" ? "text-lt-muted" : row.kind === "declined" ? "text-lt-risk" : "text-lt-ink"
              }`}>{row.stage}</span>
            </div>
          );
        })}
      </div>
      {application && (application.workflow?.events?.length || application.history.length) ? (
        <div className="mt-4 rounded-xl bg-[#f8fbfa] p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-muted">Latest comment</p>
          <p className="mt-1 text-xs leading-5 text-lt-muted">{application.workflow?.events?.at(-1)?.note || application.history.at(-1)?.note || "Application progressed to the next workflow step."}</p>
        </div>
      ) : null}
    </section>
  );
}

function ClosedApplicationHistory({ application, label, compact }: { application: MvpApplication; label: string; compact: boolean }) {
  const history = personalApplicationHistory(application);
  const visible = compact ? history.slice(-3) : history;
  return <section className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-5 shadow-[0_14px_34px_rgba(16,44,61,0.04)]">
    <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-lt-ink">Application history</p><StatusBadge tone={statusTone(application.status)}>{label}</StatusBadge></div>
    <p className="mt-2 text-xs leading-5 text-lt-muted">Closed record · no review is pending.</p>
    {visible.length ? <ol className="mt-4 grid gap-3">{visible.map((entry) => <li key={entry.id} className="rounded-xl bg-[#f8fbfa] p-3"><p className="text-xs font-semibold text-lt-ink">{entry.status} · <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time></p><p className="mt-1 text-xs leading-5 text-lt-muted">{entry.note || "No note recorded."}</p></li>)}</ol> : <p className="mt-4 text-xs leading-5 text-lt-muted">No earlier history entries were recorded.</p>}
    {visible.length < history.length ? <p className="mt-3 text-xs leading-5 text-lt-muted">Showing the latest three updates. Open My Application for the full record.</p> : null}
  </section>;
}

function applicationStage(application: MvpApplication | null): (typeof applicationStages)[number] {
  if (!application) return "Not started";
  if (application.status === "Draft") return "Draft";
  if (application.status === "Submitted to Line Manager") return "Submitted";
  if (application.status === "Awaiting Manager Review") return "Manager review";
  if (application.status === "More information requested") return "More information requested";
  if (application.status === "Approved by Line Manager") return "Manager approved";
  if (application.status === "Submitted to Apprenticeship Lead" || application.status === "Awaiting Final Approval") return "Apprenticeship Lead review";
  if (application.status === "Approved for Enrolment") return "Approved for enrolment";
  if (application.status === "Declined by Line Manager" || application.status === "Declined by Apprenticeship Lead") return "Declined";
  return "Not started";
}

function employeeApplicationState(application: MvpApplication | null): EmployeeApplicationState {
  if (!application) return "none";
  const closed = closedApplicationOutcome(application);
  if (closed) return closed.state;
  if (application.status === "Draft") return "draft";
  if (application.status === "More information requested") return "more-info";
  if (application.status === "Approved by Line Manager") return "manager-approved";
  if (application.status === "Submitted to Apprenticeship Lead" || application.status === "Awaiting Final Approval") return "lead-review";
  if (application.status === "Approved for Enrolment") return "approved-enrolment";
  if (application.status === "Declined by Line Manager" || application.status === "Declined by Apprenticeship Lead") return "declined";
  return "manager-review";
}

function applicationStateContent(context: EmployeeContext, data: MvpWorkspaceData, configurableWorkflow = false): {
  title: string;
  copy: string;
  supportingCopy: string;
  primaryAction: string;
  owner: string;
  tone: "blue" | "green" | "yellow" | "red" | "neutral";
  icon: LucideIcon;
} {
  const state = employeeApplicationState(context.application);
  const manager = context.employee ? managerName(data, context.employee) : "your line manager";
  const owner = context.application ? applicationOwnerLabel(context.application, context, data) : "You";
  const closed = closedApplicationOutcome(context.application);
  if (closed) return {
    title: closed.title, copy: closed.copy, supportingCopy: "Closed applications do not block a new application from My Programme.",
    primaryAction: "Explore programmes", owner: "Closed — no review pending", tone: closed.state === "declined" ? "red" : closed.state === "completed" ? "green" : "neutral", icon: closed.state === "completed" ? CheckCircle2 : FileText,
  };

  if (state === "none") {
    return {
      title: "You have not started an application yet.",
      copy: configurableWorkflow ? "Start one application when you are ready. You can save it as a draft before submitting it to your organisation's approval workflow." : "Start one application when you are ready. You can save it as a draft before it goes to your line manager.",
      supportingCopy: "You can still view your recommended programme and ask LevyTate Copilot for guidance.",
      primaryAction: "Start application",
      owner,
      tone: "neutral",
      icon: FileText,
    };
  }
  if (state === "draft") {
    return {
      title: "Your application is saved as a draft.",
      copy: configurableWorkflow ? "The approval workflow has not started. Review the selected programme and complete the required answers before you submit." : "It has not been sent to your line manager yet. Continue when you are ready to complete the required answers.",
      supportingCopy: "Draft answers remain editable until you submit.",
      primaryAction: "Continue application",
      owner,
      tone: "blue",
      icon: FileText,
    };
  }
  if (context.application?.workflow && state !== "more-info" && state !== "approved-enrolment" && state !== "declined") {
    const step = context.application.workflow.version.steps.find((candidate) => candidate.id === context.application?.workflow?.instance.currentStepId);
    return {
      title: `Your application is now with ${step?.label ?? "the next approval step"}.`,
      copy: `Your answers are locked while ${step?.responsibleRole ?? "the responsible reviewer"} completes this configured step.`,
      supportingCopy: "You can track each stage of your organisation's approval workflow here.",
      primaryAction: "Track application",
      owner,
      tone: "blue",
      icon: LockKeyhole,
    };
  }
  if (state === "manager-review") {
    return {
      title: `Your application has been submitted and is now with ${manager} for review.`,
      copy: "Your answers are locked while your line manager reviews the request.",
      supportingCopy: "You can view the submitted version, your programme and what happens next.",
      primaryAction: "View submitted application",
      owner,
      tone: "blue",
      icon: LockKeyhole,
    };
  }
  if (state === "more-info") {
    return {
      title: `${manager} has requested more information.`,
      copy: "Only the reopened response area should be updated before you resubmit.",
      supportingCopy: "Your original submitted answers remain visible for context.",
      primaryAction: "Provide requested information",
      owner,
      tone: "yellow",
      icon: MessageCircle,
    };
  }
  if (state === "manager-approved") {
    return {
      title: "Your line manager has approved the application.",
      copy: "It is waiting for the Apprenticeship Lead to complete the final review.",
      supportingCopy: "Your submitted answers are locked while the final review is in progress.",
      primaryAction: "Track application",
      owner,
      tone: "green",
      icon: CheckCircle2,
    };
  }
  if (state === "lead-review") {
    return {
      title: "Your application is with the Apprenticeship Lead.",
      copy: "The final review checks readiness, programme fit and enrolment timing.",
      supportingCopy: "You will see the next step here when a decision is recorded.",
      primaryAction: "Track application",
      owner,
      tone: "blue",
      icon: Clock3,
    };
  }
  if (state === "approved-enrolment") {
    return {
      title: "Your application is approved for enrolment.",
      copy: "The next step is enrolment preparation with the approved delivery partner.",
      supportingCopy: "Your Apprenticeship Lead will confirm provider introduction, dates and support arrangements.",
      primaryAction: "View enrolment next steps",
      owner,
      tone: "green",
      icon: ShieldCheck,
    };
  }
  return {
    title: "A decision has been recorded for your application.",
    copy: "Review the feedback before deciding whether to discuss another route with your manager.",
    supportingCopy: "Closed applications do not block a future application.",
    primaryAction: "Review feedback",
    owner,
    tone: "red",
    icon: FileText,
  };
}

function nextEmployeeAction(context: EmployeeContext, data: MvpWorkspaceData): EmployeeActionSummary {
  if (!context.application && !context.programmeAvailable) {
    const publishedOptions = data.organisationProgrammes.some((programme) => programme.status === "Active");
    return {
      primaryLabel: publishedOptions ? "Explore programmes" : "View programme status",
      target: "My Programme",
      heading: publishedOptions ? "Find the right programme for your role." : "No apprenticeship programme is available yet.",
      copy: publishedOptions ? "Explore the programme options published by your employer. Your Apprenticeship Lead needs to confirm a suitable pathway for your role before you apply." : "Your Apprenticeship Lead needs to publish a relevant programme before you can start an application.",
      owner: "Apprenticeship Lead",
    };
  }
  const content = applicationStateContent(context, data);
  if (closedApplicationOutcome(context.application)) return { primaryLabel: "Explore programmes", target: "My Programme", heading: content.title, copy: content.copy, owner: "You" };
  return {
    primaryLabel: content.primaryAction,
    target: "My Application",
    heading: content.title,
    copy: content.copy,
    owner: content.owner,
  };
}

function employeeStatusLabel(application: MvpApplication | null) {
  const closed = closedApplicationOutcome(application);
  if (closed) return closed.label;
  const state = employeeApplicationState(application);
  if (state === "none") return "Not started";
  if (state === "draft") return "Draft saved";
  if (state === "manager-review") return "Awaiting manager review";
  if (state === "more-info") return "More information requested";
  if (state === "manager-approved") return "Manager approved";
  if (state === "lead-review") return "Final review";
  if (state === "approved-enrolment") return "Approved for enrolment";
  return "Decision made";
}

function applicationOwnerLabel(application: MvpApplication, context: EmployeeContext, data: MvpWorkspaceData) {
  if (application.currentOwner === "Line Manager" && context.employee) return managerName(data, context.employee);
  if (application.currentOwner === "Employee" && context.employee) return context.employee.name;
  if (application.currentOwner === "Apprenticeship Lead") return data.profile.primaryContact || "Apprenticeship Lead";
  if (application.currentOwner === "Provider Partner") return context.providerName;
  return application.currentOwner;
}

function answerRows(application: MvpApplication) {
  return [
    { label: employeeQuestions.reason, value: application.reason },
    { label: employeeQuestions.careerGoal, value: application.careerGoal },
    { label: employeeQuestions.supportRequired, value: application.supportRequired },
    { label: employeeQuestions.managerNote, value: application.managerNote },
  ];
}

function latestHistory(application: MvpApplication) {
  return personalApplicationHistory(application).at(-1) ?? null;
}

function statusToneFromState(tone: "blue" | "green" | "yellow" | "red" | "neutral") {
  if (tone === "green") return "green";
  if (tone === "yellow") return "yellow";
  if (tone === "red") return "red";
  if (tone === "blue") return "blue";
  return "neutral";
}

function timelineRows(application: MvpApplication | null) {
  if (application?.workflow) {
    const { instance, version } = application.workflow;
    const currentIndex = Math.max(0, version.steps.findIndex((step) => step.id === instance.currentStepId));
    if (instance.state === "declined") return [...version.steps.slice(0, currentIndex).map((step) => ({ stage: step.label, kind: "complete" as const })), { stage: "Declined", kind: "declined" as const }];
    return version.steps.map((step, index) => ({ stage: instance.state === "needs_information" && index === currentIndex ? "More information requested" : step.label, kind: index < currentIndex ? "complete" as const : index === currentIndex ? "current" as const : "future" as const }));
  }
  const current = applicationStage(application);
  const currentIndex = applicationStages.indexOf(current);
  if (current === "Declined") {
    return applicationStages
      .filter((stage) => ["Submitted", "Manager review", "Declined"].includes(stage))
      .map((stage) => ({ stage, kind: stage === "Declined" ? "declined" : "complete" as const }));
  }

  return applicationStages
    .filter((stage) => {
      if (!application && stage !== "Not started" && stage !== "Draft" && stage !== "Submitted") return false;
      if (stage === "More information requested" && current !== "More information requested") return false;
      if (stage === "Declined") return false;
      if (currentIndex <= applicationStages.indexOf("Manager review") && applicationStages.indexOf(stage) > applicationStages.indexOf("Manager approved")) return false;
      return true;
    })
    .map((stage, index, stages) => {
      const stageIndex = applicationStages.indexOf(stage);
      if (stage === current) return { stage, kind: "current" as const };
      if (stageIndex < currentIndex) return { stage, kind: "complete" as const };
      if (stageIndex === currentIndex + 1 || (!application && index <= 2)) return { stage, kind: "future" as const };
      if (index === stages.length - 1) return { stage, kind: "future" as const };
      return { stage, kind: "future" as const };
    });
}

function providerLabel(data: MvpWorkspaceData, providerId: string | undefined) {
  if (!providerId) return "Approved delivery partner";
  const provider = data.providers.find((item) => item.providerId === providerId);
  if (provider?.providerName) return provider.providerName;
  const label = providerId
    .replace(/^provider[-_]/, "")
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.toLowerCase() === "qa" ? "QA" : part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return label || "Approved delivery partner";
}

function deliveryForProgramme(data: MvpWorkspaceData, mapping: MvpPathwayMapping | null) {
  if (!mapping) return "Delivery model to confirm";
  const programme = data.providerProgrammes.find((item) =>
    item.linkedStandardId === mapping.apprenticeshipStandardId || item.linkedStandardIds.includes(mapping.apprenticeshipStandardId)
  );
  return programme?.deliveryModels?.[0] ?? mapping.deliveryPreference ?? "Delivery model to confirm";
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "there";
}

function formatDate(value: string) {
  if (!value) return "date to confirm";
  return value.slice(0, 10);
}
