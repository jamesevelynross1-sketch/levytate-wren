"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { RequestStatus } from "@/lib/levytate/domain";
import { getApprenticeshipStandard } from "@/lib/levytate/domain";
import {
  EmptyState,
  ListResultsBar,
  FilteredEmptyState,
  FormActions,
  FormGrid,
  FormSelect,
  FormTextArea,
  MvpModal,
  MvpPanel,
  MvpToolbar,
  StatusBadge,
  TableAction,
  TableBody,
  TableHead,
  TableShell,
} from "@/components/levytate-mvp/MvpUi";
import { SearchableFormSelect } from "@/components/levytate-mvp/MvpUi";
import { OperationalMetricRail, StageTracker } from "@/components/levytate-mvp/OperationalVisuals";
import { useMvpWorkspace, type WorkspaceMutationResult } from "@/components/levytate-mvp/MvpWorkspaceStore";
import { ApplicationPreEnrolmentModal } from "@/components/levytate-mvp/ApplicationPreEnrolmentModal";
import { displayEmployee, includesSearch, statusTone } from "@/components/levytate-mvp/module-utils";
import { managerName } from "@/lib/levytate/mvp/workspace-insights";
import { applicationProgrammeOptions, applicationProgrammeLabel } from "@/lib/levytate/mvp/application-programme-options";

import {
  buildApplicationHistoryEntry,
  activeApplicationStatuses,
  createMvpId,
  nowIso,
  type MvpApplication,
} from "@/lib/levytate/mvp/workspace";

const requestStatuses: RequestStatus[] = [
  "Draft",
  "Submitted to Line Manager",
  "Awaiting Manager Review",
  "More information requested",
  "Declined by Line Manager",
  "Approved by Line Manager",
  "Submitted to Apprenticeship Lead",
  "Awaiting Final Approval",
  "Declined by Apprenticeship Lead",
  "Approved for Enrolment",
  "Withdrawn",
  "Completed",
  "Cancelled",
];

const reviewableManagerStatuses: RequestStatus[] = ["Submitted to Line Manager", "Awaiting Manager Review"];
const reviewableLeadStatuses: RequestStatus[] = ["Approved by Line Manager", "Submitted to Apprenticeship Lead", "Awaiting Final Approval"];

type ApplicationsModuleProps = {
  onOpenDirectReport?: (employeeId: string) => void;
  initialApplicationId?: string | null;
  onApplicationSelectionChange?: (applicationId: string | null) => void;
};

export function ApplicationsModule({
  onOpenDirectReport,
  initialApplicationId = null,
  onApplicationSelectionChange,
}: ApplicationsModuleProps = {}) {
  const { data, saveApplication, saveOrganisationProgramme, meta } = useMvpWorkspace();
  const configurableWorkflowPublished = meta?.applicationWorkflowPublished === true;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [ownerFilter, setOwnerFilter] = useState("All");
  const [draft, setDraft] = useState<MvpApplication | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialApplicationId ?? null);
  const [error, setError] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishingProgramme, setPublishingProgramme] = useState(false);
  const [publicationProgrammeId, setPublicationProgrammeId] = useState("");
  const [handoff, setHandoff] = useState<MvpApplication | null>(null);
  const [handoffConfirmation, setHandoffConfirmation] = useState("");

  useEffect(() => {
    setSelectedId(initialApplicationId ?? null);
  }, [initialApplicationId]);

  useEffect(() => {
    onApplicationSelectionChange?.(selectedId);
  }, [onApplicationSelectionChange, selectedId]);

  const activeSet = useMemo(() => new Set(activeApplicationStatuses()), []);

  if (meta?.userRole === "Line Manager") {
    return <LineManagerApprovalsModule onOpenDirectReport={onOpenDirectReport} initialApplicationId={initialApplicationId} onApplicationSelectionChange={onApplicationSelectionChange} />;
  }
  const visible = data.applications.filter((application) => {
    const employee = data.employees.find((item) => item.id === application.employeeId);
    const standard = getApprenticeshipStandard(application.apprenticeshipStandardId);
    return (status === "All" || application.status === status)
      && (ownerFilter === "All" || application.currentOwner === ownerFilter)
      && includesSearch(
        [employee?.name, employee?.department, employee?.site, standard?.title, standard?.referenceCode, application.status, application.currentOwner],
        search,
      );
  });

  const filtered=Boolean(search.trim()) || status!=="All" || ownerFilter!=="All";
  function clearFilters(){setSearch("");setStatus("All");setOwnerFilter("All");}

  const queueSummary = {
    total: data.applications.filter((application) => activeSet.has(application.status)).length,
    manager: data.applications.filter((application) => reviewableManagerStatuses.includes(application.status)).length,
    lead: data.applications.filter((application) => reviewableLeadStatuses.includes(application.status)).length,
    enrolment: data.applications.filter((application) => application.status === "Approved for Enrolment").length,
  };

  const selectedApplication = selectedId
    ? data.applications.find((application) => application.id === selectedId) ?? null
    : null;
  const draftUsesConfigurableWorkflow = Boolean(draft && configurableWorkflowPublished && (
    draft.workflowPreview || !data.applications.some((application) => application.id === draft.id)
  ));

  function startPreEnrolment(application: MvpApplication) {
    setSelectedId(null);
    setHandoff(application);
  }

  const programmeOptions = draft ? applicationProgrammeOptions(data, draft.employeeId) : [];
  const selectedProgramme = programmeOptions.find(option => option.standard.id === draft?.apprenticeshipStandardId);
  const publicationOffer = selectedProgramme?.offers.find(offer => offer.programmeId === publicationProgrammeId)
    ?? (selectedProgramme?.offers.length === 1 ? selectedProgramme.offers[0] : undefined);

  async function publishProgramme() {
    if (publishingProgramme || savingDraft || !selectedProgramme || selectedProgramme.published || !publicationOffer) return;
    setPublishingProgramme(true);
    setError("");
    try {
      const now = nowIso();
      const result = await saveOrganisationProgramme({ programmeId: publicationOffer.programmeId, providerId: publicationOffer.providerId, status: "Active", selectedAt: now, updatedAt: now });
      if (!result.ok) setError(result.message);
    } catch { setError("Programme publication could not be confirmed. Your draft has been kept; check My Programmes before retrying."); }
    finally { setPublishingProgramme(false); }
  }

  function blank(): MvpApplication {
    const employee = data.employees.find((item) => item.status === "Active");
    setPublicationProgrammeId("");
    setError("");
    const now = nowIso();
    return {
      id: createMvpId("application"),
      employeeId: employee?.id ?? "",
      apprenticeshipStandardId: "",
      status: "Draft",
      currentOwner: "Employee",
      reason: "",
      careerGoal: "",
      supportRequired: "",
      managerNote: "",
      submittedAt: now,
      updatedAt: now,
      history: [buildApplicationHistoryEntry("Draft", "Application draft created.", now)],
    };
  }

  async function saveDraft(event: FormEvent) {
    event.preventDefault();
    if (!draft || savingDraft || publishingProgramme) return;
    if (!draft.employeeId || !draft.apprenticeshipStandardId) {
      setError("Employee and apprenticeship standard are required.");
      return;
    }
    if (!selectedProgramme || !selectedProgramme.published) {
      setError("Select a verified apprenticeship programme and add it to My Programmes before saving.");
      return;
    }
    const anotherActive = data.applications.some(
      (item) => item.employeeId === draft.employeeId && item.id !== draft.id && activeSet.has(item.status),
    );
    if (anotherActive && activeSet.has(draft.status)) {
      setError("This employee already has an active application.");
      return;
    }
    setSavingDraft(true);
    setError("");
    try {
      const result = await saveApplication({ ...draft, status: "Draft", currentOwner: "Employee", updatedAt: nowIso() });
      if (!result.ok) { setError(result.message); return; }
      setDraft(null);
    } catch { setError("The application save could not be confirmed. Your draft has been retained. Check the record before retrying."); }
    finally { setSavingDraft(false); }
  }

  return (
    <div className="grid min-w-0 gap-5">
      {handoffConfirmation ? <p role="status" className="rounded-xl bg-[#eef7f5] p-4 text-sm text-lt-accent">{handoffConfirmation}</p> : null}
      <OperationalMetricRail items={[
        { label: "Active applications", value: queueSummary.total },
        { label: "Manager review", value: queueSummary.manager, tone: "watch" },
        { label: "Lead review", value: queueSummary.lead, tone: "watch" },
        { label: "Ready for enrolment", value: queueSummary.enrolment, tone: "healthy" },
      ]} />

      <MvpPanel title="Applications" eyebrow="Approval workflow">
        <MvpToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search employee, standard, site or status"
          actionLabel="Create application"
          onAction={() => setDraft(blank())}
          filters={
            <div className="grid gap-2 sm:grid-cols-2">
              <select aria-label="Application status" value={status} onChange={(event) => setStatus(event.target.value)} className="lt-control h-11 min-w-0 px-3 text-sm"><option value="All">All statuses</option>{requestStatuses.map((item) => <option key={item}>{item}</option>)}</select>
              <select aria-label="Current owner" value={ownerFilter} onChange={(event) => setOwnerFilter(event.target.value)} className="lt-control h-11 min-w-0 px-3 text-sm"><option value="All">All owners</option><option>Employee</option><option>Line Manager</option><option>Apprenticeship Lead</option><option>Employer Admin</option><option>Provider Partner</option><option>Completed</option></select>
            </div>
          }
        />

        <ListResultsBar count={visible.length} total={data.applications.length} singular="application" plural="applications" filtered={filtered} onReset={clearFilters}/>
        {visible.length ? (
          <TableShell responsive label="Applications" testId="applications-responsive-list" tableClassName="lt-application-table">
            <colgroup><col className="lt-app-col-person"/><col className="lt-app-col-programme"/><col className="lt-app-col-status"/><col className="lt-app-col-date"/><col className="lt-app-col-actions"/></colgroup>
            <TableHead><tr role="row">
              <th scope="col" role="columnheader">Employee</th>
              <th scope="col" role="columnheader">Programme</th>
              <th scope="col" role="columnheader">Status &amp; owner</th>
              <th scope="col" role="columnheader">Date</th>
              <th scope="col" role="columnheader" className="text-right">Actions</th>
            </tr></TableHead>
            <TableBody>
              {visible.map((application) => {
                const employee = data.employees.find((item) => item.id === application.employeeId);
                const standard = getApprenticeshipStandard(application.apprenticeshipStandardId);
                const tracker=applicationTracker(application);
                const recordedDate=application.submittedAt.slice(0,10);
                const displayDate=recordedDate&&Number.isFinite(Date.parse(recordedDate))?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(recordedDate)):"Not recorded";
                return <tr key={application.id} role="row">
                  <td role="cell" className="lt-mobile-record-title">
                    <p className="lt-record-name">{displayEmployee(employee)}</p>
                    <p className="lt-record-meta">{[employee?.department,employee?.site].filter(Boolean).join(" · ")||"Department and site to confirm"}</p>
                  </td>
                  <td role="cell" className="lt-app-programme"><span aria-hidden="true" className="lt-mobile-field-label">Programme</span>
                    <p className="lt-record-name font-medium">{standard?.title ?? application.apprenticeshipStandardId}</p>
                    <p className="lt-record-meta">{standard?.referenceCode ?? "Reference to confirm"}</p>
                  </td>
                  <td role="cell" className="lt-app-status"><span aria-hidden="true" className="lt-mobile-field-label">Status &amp; owner</span>
                    <StatusBadge tone={statusTone(application.status)}>{application.status}</StatusBadge>
                    <p className="lt-record-meta" data-testid="application-owner">{application.currentOwner}</p>
                    <p className="lt-record-meta whitespace-nowrap" data-testid="application-stage">Stage {tracker.currentIndex + 1} of {tracker.stages.length}</p>
                    {application.status==="Draft"?<p className="lt-record-meta">Awaiting employee submission</p>:null}
                  </td>
                  <td role="cell"><span aria-hidden="true" className="lt-mobile-field-label">Date</span><time className="lt-app-date" dateTime={recordedDate||undefined}>{displayDate}</time><p className="lt-record-meta">{application.status==="Draft"?"Draft created":"Submitted"}</p></td>
                  <td role="cell" className="lt-mobile-record-actions"><div className="lt-app-actions">
                    <TableAction onClick={() => setSelectedId(application.id)}>View</TableAction>
                    {application.status === "Draft" && !application.workflow ? <TableAction onClick={() => setDraft({ ...application })}>Edit draft</TableAction> : null}
                    <ApplicationHandoffControls application={application} onStartPreEnrolment={() => startPreEnrolment(application)} compact />
                  </div></td>
                </tr>;
              })}
            </TableBody>
          </TableShell>
        ) : filtered ? <FilteredEmptyState title="No applications match these filters" onReset={clearFilters}/> : (
          <EmptyState
            title="No applications yet"
            copy="Choose an apprenticeship offered by a verified provider and track it through manager review, lead review and enrolment readiness."
            actionLabel="Create application"
            onAction={() => setDraft(blank())}
          />
        )}
      </MvpPanel>

      {draft ? (
        <MvpModal title={data.applications.some((item) => item.id === draft.id) ? "Edit application" : "Create application"} eyebrow="Application workflow" onClose={() => { if (!savingDraft && !publishingProgramme) setDraft(null); }}>
          <form onSubmit={saveDraft}>
            <fieldset className="min-w-0" disabled={savingDraft || publishingProgramme}>
            <FormGrid>
              <FormSelect
                label="Employee"
                value={draft.employeeId}
                onChange={(value) => {
                  const employee = data.employees.find((item) => item.id === value);
                  setDraft({
                    ...draft,
                    employeeId: value,
                    apprenticeshipStandardId: draft.apprenticeshipStandardId,
                    supportRequired: draft.supportRequired || `Manager: ${employee ? managerName(data, employee) : "Not assigned"}`,
                  });
                }}
                required
                options={[{ value: "", label: "Select employee" }, ...data.employees.filter((item) => item.status === "Active").map((item) => ({ value: item.id, label: item.name }))]}
              />
              {(
                <div className="grid gap-1.5 text-xs font-semibold text-lt-muted">
                  Status
                  <div className="min-h-11 rounded-lg border border-[#102c3d]/[0.07] bg-[#f8fbfa] px-3 py-3 text-sm font-medium text-lt-ink">Draft · Owner: Employee</div>
                </div>
              )}
              <SearchableFormSelect
                key={draft.id}
                label="Apprenticeship programme"
                placeholder="Search programme, level or provider"
                value={draft.apprenticeshipStandardId}
                onChange={(value) => { setPublicationProgrammeId(""); setError(""); setDraft({ ...draft, apprenticeshipStandardId: value }); }}
                required
                wide
                options={[
                  { value: "", label: "Select an available apprenticeship programme" },
                  ...programmeOptions.map(option => ({ value: option.standard.id, label: applicationProgrammeLabel(option), searchText: [option.standard.referenceCode, ...option.offers.flatMap(offer=>[offer.providerName,offer.programmeName])].join(" ") })),
                ]}
              />
              <div className="space-y-3 text-xs leading-5 text-lt-muted md:col-span-2">
                <p>{programmeOptions.length ? "Choose any available programme. Role recommendations are guidance only; the provider is confirmed during pre-enrolment." : "No verified, active programmes are available. Check the Marketplace."}</p>
                {selectedProgramme?.published ? <p className="font-semibold text-lt-accent">Available in My Programmes · {Array.from(new Set(selectedProgramme.offers.filter(offer => offer.published).map(offer => offer.providerName))).join(", ")}</p> : null}
                {selectedProgramme && !selectedProgramme.published ? <section className="grid gap-3 rounded-xl border border-[#102c3d]/10 bg-[#f8fbfa] p-4">
                  <p className="font-semibold">Add this apprenticeship to your organisation before saving the application.</p>
                  <FormSelect label="Provider programme to publish" value={publicationOffer?.programmeId ?? ""} onChange={setPublicationProgrammeId} options={[{ value: "", label: "Select a provider programme" }, ...selectedProgramme.offers.map(offer => ({ value: offer.programmeId, label: `${offer.providerName} · ${offer.programmeName}` }))]} />
                  <p>Publishing makes this programme available to your organisation&apos;s employees. It does not enrol this employee or assign a provider to the application.</p>
                  <button type="button" disabled={!publicationOffer || publishingProgramme || savingDraft} onClick={() => void publishProgramme()} className="min-h-11 justify-self-start rounded-lg bg-[#102c3d] px-4 text-xs font-semibold text-white disabled:opacity-50">{publishingProgramme ? "Publishing…" : "Add to My Programmes"}</button>
                </section> : null}
              </div>
              <div className="md:col-span-2"><h3 className="border-t border-lt-border pt-3 text-sm font-semibold">Development context</h3><p className="mt-1 text-xs text-lt-muted">Add useful context for the employee to review before submitting.</p></div>
              <FormTextArea label="Reason for interest" value={draft.reason} onChange={(value) => setDraft({ ...draft, reason: value })} wide />
              <FormTextArea label="Career goal" value={draft.careerGoal} onChange={(value) => setDraft({ ...draft, careerGoal: value })} wide />
              <FormTextArea label="Support required" value={draft.supportRequired} onChange={(value) => setDraft({ ...draft, supportRequired: value })} wide />
            </FormGrid>
            </fieldset>
            {draftUsesConfigurableWorkflow ? <p className="mt-4 rounded-xl bg-[#eef7f5] px-4 py-3 text-xs font-semibold leading-5 text-lt-accent">Application draft created for the employee. The employee needs to review and submit it before the approval workflow begins.</p> : null}
            <FormActions onCancel={() => setDraft(null)} label={savingDraft ? "Saving…" : draftUsesConfigurableWorkflow ? "Save draft" : "Save application"} error={error} disabled={savingDraft || publishingProgramme} submissionBlocked={!selectedProgramme?.published} />
          </form>
        </MvpModal>
      ) : null}

      {selectedApplication ? selectedApplication.workflow ? (
        <ConfigurableWorkflowDecisionModal application={selectedApplication} onClose={() => setSelectedId(null)} onStartPreEnrolment={() => startPreEnrolment(selectedApplication)} />
      ) : (
        <ApplicationDetailModal application={selectedApplication} onClose={() => setSelectedId(null)} onStartPreEnrolment={() => startPreEnrolment(selectedApplication)} />
      ) : null}
      {handoff ? <ApplicationPreEnrolmentModal application={handoff} onClose={() => setHandoff(null)} onComplete={() => { setHandoff(null); setHandoffConfirmation("Pre-enrolment has been created. Open Learners to complete eligibility and employer checks."); }} /> : null}
    </div>
  );
}

function LineManagerApprovalsModule({ onOpenDirectReport, initialApplicationId, onApplicationSelectionChange }: ApplicationsModuleProps) {
  const { data, updateApplicationStatus, meta } = useMvpWorkspace();
  const [selectedId, setSelectedId] = useState<string | null>(initialApplicationId ?? null);

  useEffect(() => {
    setSelectedId(initialApplicationId ?? null);
  }, [initialApplicationId]);

  function selectApplication(applicationId: string | null) {
    setSelectedId(applicationId);
    onApplicationSelectionChange?.(applicationId);
  }

  const manager = data.employees.find((employee) =>
    employee.status === "Active" && employee.email.trim().toLowerCase() === (meta?.userEmail ?? "").trim().toLowerCase()
  );
  const directReports = data.employees.filter((employee) => employee.managerId === manager?.id);
  const directReportIds = new Set(directReports.map((employee) => employee.id));
  const queue = data.applications
    .filter((application) => directReportIds.has(application.employeeId) && !application.workflowPreview && reviewableManagerStatuses.includes(application.status))
    .sort((a, b) => {
      const statusRank = reviewableManagerStatuses.indexOf(a.status) - reviewableManagerStatuses.indexOf(b.status);
      return statusRank || a.submittedAt.localeCompare(b.submittedAt);
    });
  const supportCount = data.applications.filter((application) =>
    directReportIds.has(application.employeeId) && application.status === "More information requested"
  ).length;
  const selectedApplication = selectedId ? queue.find((application) => application.id === selectedId) ?? null : null;
  const selectionFailed = Boolean(selectedId && !selectedApplication);
  const selectedRecordElsewhere = selectedId ? data.applications.find((application) => application.id === selectedId && directReportIds.has(application.employeeId)) : null;

  return (
    <div className="grid min-w-0 gap-5">
      <OperationalMetricRail items={[
        { label: "Awaiting review", value: queue.length, tone: queue.length ? "watch" : "healthy" },
        { label: "Returned to employee", value: supportCount, tone: supportCount ? "watch" : "healthy" },
        { label: "Direct reports", value: directReports.length },
      ]} />

      <MvpPanel title="Approvals" eyebrow="Line manager review">
        {selectionFailed ? (
          <div role={selectedRecordElsewhere ? "status" : "alert"}
            className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm leading-6 ${selectedRecordElsewhere ? "border-lt-border bg-[#f4f8f6] text-lt-secondary" : "border-[#bf4159]/[0.12] bg-[#fff4f5] text-[#9d344b]"}`}>
            <p>{selectedRecordElsewhere ? "That application has already moved on. Its current status is " + selectedRecordElsewhere.status + ". Choose another application awaiting review." : "That application is not available in your current review queue. Refresh to check its latest status."}</p>
            <button type="button" onClick={() => selectApplication(null)} className="min-h-10 rounded-lg border border-lt-border bg-white px-3 text-xs font-semibold text-lt-ink">Clear selection</button>
          </div>
        ) : null}
        {queue.length ? (
          <div className="grid gap-3">
            {queue.map((application) => {
              const employee = data.employees.find((item) => item.id === application.employeeId);
              const standard = getApprenticeshipStandard(application.apprenticeshipStandardId);
              return (
                <article key={application.id} className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-4 shadow-[0_14px_32px_rgba(16,44,61,0.035)]">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-lt-ink">{displayEmployee(employee)}</h3>
                        <StatusBadge tone={statusTone(application.status)}>{application.status}</StatusBadge>
                      </div>
                      <p className="mt-1 text-sm leading-6 text-lt-muted">{employee?.jobTitle || "Role to confirm"} - {employee?.department || "Department to confirm"} - {employee?.site || "Site to confirm"}</p>
                      <p className="mt-3 text-sm font-semibold text-lt-ink">{standard?.title ?? application.apprenticeshipStandardId}</p>
                      <p className="mt-1 line-clamp-2 text-sm leading-6 text-lt-muted">{application.reason || "No reason recorded yet."}</p>
                      <p className="mt-2 text-xs font-medium text-lt-muted">Submitted {application.submittedAt.slice(0, 10)}</p>
                    </div>
                    <div className="flex flex-col items-stretch gap-2">
                      <button type="button" onClick={() => selectApplication(application.id)} className="h-10 rounded-full bg-[#102c3d] px-4 text-xs font-semibold text-white transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#159b8f]/[0.15]">
                        Review application
                      </button>
                      {employee ? <button type="button" onClick={() => onOpenDirectReport?.(employee.id)} className="px-2 py-1 text-xs font-semibold text-[#0b766b] transition hover:text-lt-ink">View apprenticeship journey</button> : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#102c3d]/[0.14] bg-[#f8fbfa] px-5 py-10 text-center">
            <h3 className="text-base font-semibold text-lt-ink">No applications awaiting review</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-lt-muted">Applications will appear here only when a direct report has submitted or resubmitted a request for your decision.</p>
          </div>
        )}
      </MvpPanel>

      {selectedApplication ? (
        selectedApplication.workflow ? <ConfigurableWorkflowDecisionModal application={selectedApplication} onClose={() => selectApplication(null)} /> : <ManagerReviewModal
          application={selectedApplication}
          managerName={manager?.name ?? "Line Manager"}
          onClose={() => selectApplication(null)}
          onDecision={(status, note) => updateApplicationStatus(selectedApplication.id, status, note)}
        />
      ) : null}
    </div>
  );
}

function ManagerReviewModal({ application, managerName: reviewerName, onClose, onDecision }: {
  application: MvpApplication;
  managerName: string;
  onClose: () => void;
  onDecision: (status: RequestStatus, note: string) => Promise<WorkspaceMutationResult>;
}) {
  const { data } = useMvpWorkspace();
  const [decision, setDecision] = useState<"approve" | "info" | "decline" | null>(null);
  const [supportReason, setSupportReason] = useState("");
  const [workplaceSupport, setWorkplaceSupport] = useState("");
  const [leadNote, setLeadNote] = useState("");
  const [informationRequest, setInformationRequest] = useState("");
  const [declineReason, setDeclineReason] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);

  const employee = data.employees.find((item) => item.id === application.employeeId);
  const role = data.roles.find((item) => item.id === employee?.roleId);
  const standard = getApprenticeshipStandard(application.apprenticeshipStandardId);
  const mapping = role?.pathwayMappings.find((item) => item.apprenticeshipStandardId === application.apprenticeshipStandardId);
  const programme = data.providerProgrammes.find((item) =>
    item.linkedStandardId === application.apprenticeshipStandardId || item.linkedStandardIds.includes(application.apprenticeshipStandardId)
  );
  const profile = data.employeeDevelopmentProfiles.find((item) => item.employeeId === application.employeeId);
  const latestHistory = application.history.at(-1);
  const canDecide = reviewableManagerStatuses.includes(application.status);

  async function submitDecision(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (decision === "approve") {
      if (!supportReason.trim() || !workplaceSupport.trim()) {
        setError("Please confirm why you support the application and what workplace support the team can provide.");
        return;
      }
      setBusy(true);
      const result = await onDecision("Approved by Line Manager", [
        `Manager decision by ${reviewerName}: approved for Apprenticeship Lead review.`,
        `Why supported: ${supportReason.trim()}`,
        `Workplace opportunity or support: ${workplaceSupport.trim()}`,
        leadNote.trim() ? `Notes for Apprenticeship Lead: ${leadNote.trim()}` : "",
      ].filter(Boolean).join("\n"));
      setBusy(false);
      if (!result.ok) { setError(result.message); return; }
      setConfirmation("Application approved and sent to the Apprenticeship Lead for final review.");
      return;
    }

    if (decision === "info") {
      if (!informationRequest.trim()) {
        setError("Please write the information you need from the employee.");
        return;
      }
      setBusy(true);
      const result = await onDecision("More information requested", [
        `Manager decision by ${reviewerName}: more information requested.`,
        `Request: ${informationRequest.trim()}`,
      ].join("\n"));
      setBusy(false);
      if (!result.ok) { setError(result.message); return; }
      setConfirmation("The application has been returned to the employee for more information.");
      return;
    }

    if (decision === "decline") {
      if (!declineReason.trim()) {
        setError("Please provide a clear reason for declining the application.");
        return;
      }
      setBusy(true);
      const result = await onDecision("Declined by Line Manager", [
        `Manager decision by ${reviewerName}: declined.`,
        `Reason: ${declineReason.trim()}`,
        nextStep.trim() ? `Suggested next step: ${nextStep.trim()}` : "",
        leadNote.trim() ? `Note for Apprenticeship Lead: ${leadNote.trim()}` : "",
      ].filter(Boolean).join("\n"));
      setBusy(false);
      if (!result.ok) { setError(result.message); return; }
      setConfirmation("The application has been declined and the employee will be able to review your feedback.");
      return;
    }

    setError("Choose approve, request more information or decline.");
  }

  return (
    <MvpModal title="Review application" eyebrow="Line manager decision" onClose={onClose} wide>
      <div className="mb-5 border-y border-[#102c3d]/[0.07] py-4"><StageTracker {...applicationTracker(application)} tone={application.status === "More information requested" ? "watch" : "info"} exceptionalStatus={application.status.startsWith("Declined") ? { label: application.status, tone: "risk" } : undefined} /></div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="grid gap-4">
          <ReviewSection title="Employee">
            <div className="grid gap-3 sm:grid-cols-2">
              <ReviewFact label="Employee" value={displayEmployee(employee)} />
              <ReviewFact label="Current role" value={employee?.jobTitle || "Role to confirm"} />
              <ReviewFact label="Team" value={employee?.department || "Department to confirm"} />
              <ReviewFact label="Site" value={employee?.site || "Site to confirm"} />
              <ReviewFact label="Manager" value={employee ? managerName(data, employee) : "Manager to confirm"} />
              <ReviewFact label="Development status" value={profile?.stage === "recommendation_ready" ? "Recommendation ready" : "Discovery in progress"} />
            </div>
          </ReviewSection>

          <ReviewSection title="Programme">
            <h3 className="text-lg font-semibold text-lt-ink">{programme?.programmeName ?? standard?.title ?? application.apprenticeshipStandardId}</h3>
            <p className="mt-2 text-sm leading-6 text-lt-muted">{programme?.shortDescription || standard?.overview || "Programme summary will be confirmed by the Apprenticeship Lead."}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <ReviewFact label="Provider" value={data.providers.find((provider) => provider.providerId === programme?.providerId)?.providerName ?? "Provider to confirm"} />
              <ReviewFact label="Duration" value={programme?.duration || standard?.typicalDuration || "Duration to confirm"} />
              <ReviewFact label="Delivery model" value={programme?.deliveryModels[0] || "Delivery to confirm"} />
              <ReviewFact label="Time commitment" value="Manager to confirm protected learning time" />
            </div>
            <details className="mt-4 rounded-xl border border-[#102c3d]/[0.07] bg-white">
              <summary className="cursor-pointer list-none px-4 py-3 text-xs font-semibold text-lt-muted">Funding and standard details</summary>
              <div className="border-t border-[#102c3d]/[0.06] px-4 py-3 text-sm leading-6 text-lt-muted">
                <p>{standard ? `Level ${standard.level} - ${standard.title} - ${standard.referenceCode}` : application.apprenticeshipStandardId}</p>
                <p>{mapping?.fundingRoute ?? programme?.fundingRoute ?? "Potential funding route to confirm"}</p>
              </div>
            </details>
          </ReviewSection>

          <ReviewSection title="Why this may fit">
            <p className="text-sm leading-6 text-lt-muted">
              LevyTate identified a credible alignment between the {employee?.jobTitle || "current role"} responsibilities held by {employee?.name ?? "the employee"} and {standard?.title ?? "the selected programme"}. The manager should still confirm workload, role relevance and available support before approving.
            </p>
            <div className="mt-4 grid gap-3">
              <EvidenceItem label="Role relevance" value={mapping?.businessRationale || `${employee?.jobTitle || "The role"} has responsibilities that can generate workplace evidence for this route.`} />
              <EvidenceItem label="Employee development goal" value={application.careerGoal || "Career goal not yet captured."} />
              <EvidenceItem label="Business benefit" value={programme?.expectedOutcomes[0] || "Improved capability should be evidenced through current team priorities."} />
              <EvidenceItem label="Uncertainty to check" value="Confirm workload, evidence opportunities and protected learning support before deciding." />
            </div>
          </ReviewSection>
        </div>

        <div className="grid gap-4">
          <ReviewSection title="Employee answers">
            <div className="grid gap-3">
              <AnswerBlock question="Why are you interested?" answer={application.reason} />
              <AnswerBlock question="How could it help your current role or future development?" answer={application.careerGoal} />
              <AnswerBlock question="What support will you need?" answer={application.supportRequired} />
              <AnswerBlock question="Is there anything your manager should know?" answer={application.managerNote} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <ReviewFact label="Submitted" value={application.submittedAt.slice(0, 10)} />
              <ReviewFact label="Version" value="Submitted version 1" />
              <ReviewFact label="Latest update" value={latestHistory?.createdAt.slice(0, 10) ?? application.updatedAt.slice(0, 10)} />
            </div>
          </ReviewSection>

          <ReviewSection title="Manager considerations">
            <ul className="grid gap-2 text-sm leading-6 text-lt-muted">
              {[
                "Is the programme relevant to the employee's current or planned role?",
                "Can the learning be applied in the workplace?",
                "Can the team support the time commitment?",
                "Is the employee ready to participate?",
                "Is further information needed?",
                "Is there a clear employee and business benefit?",
              ].map((item) => <li key={item} className="rounded-lg bg-[#f8fbfa] px-3 py-2 ring-1 ring-[#102c3d]/[0.05]">{item}</li>)}
            </ul>
          </ReviewSection>

          <ReviewSection title="Decision">
            {confirmation ? (
              <div className="rounded-xl bg-[#edf7f3] p-4 text-sm font-semibold leading-6 text-lt-accent ring-1 ring-[#159b8f]/[0.15]">{confirmation}</div>
            ) : null}
            {!confirmation && canDecide ? (
              <form onSubmit={submitDecision}>
                <div className="grid gap-2 sm:grid-cols-3">
                  <DecisionButton active={decision === "approve"} onClick={() => setDecision("approve")}>Approve</DecisionButton>
                  <DecisionButton active={decision === "info"} onClick={() => setDecision("info")}>Request more information</DecisionButton>
                  <DecisionButton active={decision === "decline"} onClick={() => setDecision("decline")} danger>Decline</DecisionButton>
                </div>

                {decision === "approve" ? (
                  <div className="mt-4 grid gap-3">
                    <FormTextArea label="Why do you support this application?" value={supportReason} onChange={setSupportReason} required />
                    <FormTextArea label="What workplace opportunity or support can the team provide?" value={workplaceSupport} onChange={setWorkplaceSupport} required />
                    <FormTextArea label="Any notes for the Apprenticeship Lead?" value={leadNote} onChange={setLeadNote} />
                  </div>
                ) : null}

                {decision === "info" ? (
                  <div className="mt-4">
                    <FormTextArea label="What information do you need from the employee?" value={informationRequest} onChange={setInformationRequest} required rows={4} />
                  </div>
                ) : null}

                {decision === "decline" ? (
                  <div className="mt-4 grid gap-3">
                    <FormTextArea label="Clear reason for declining" value={declineReason} onChange={setDeclineReason} required />
                    <FormTextArea label="Suggested next step" value={nextStep} onChange={setNextStep} />
                    <FormTextArea label="Optional note for the Apprenticeship Lead" value={leadNote} onChange={setLeadNote} />
                  </div>
                ) : null}

                <div className="mt-4 flex flex-col gap-3 border-t border-[#102c3d]/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
                  {error ? <p className="text-xs font-semibold text-lt-risk">{error}</p> : <p className="text-xs leading-5 text-lt-muted">Your decision will be recorded in the application history.</p>}
                  <button disabled={busy} className="h-10 rounded-full bg-[#102c3d] px-5 text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving decision…" : "Confirm decision"}</button>
                </div>
              </form>
            ) : null}
            {!canDecide && !confirmation ? <p className="text-sm leading-6 text-lt-muted">This application is no longer awaiting a line manager decision.</p> : null}
          </ReviewSection>

          <ReviewSection title="Application history">
            <div className="grid gap-3">
              {application.history.map((entry) => (
                <div key={entry.id} className="rounded-xl bg-[#f8fbfa] px-4 py-3 ring-1 ring-[#102c3d]/[0.06]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-lt-ink">{entry.status}</p>
                      <p className="mt-1 whitespace-pre-line text-xs leading-5 text-lt-muted">{entry.note}</p>
                    </div>
                    <span className="text-xs font-semibold text-lt-muted">{entry.owner}</span>
                  </div>
                  <p className="mt-2 text-xs font-medium text-lt-muted">{entry.createdAt.slice(0, 10)}</p>
                </div>
              ))}
            </div>
          </ReviewSection>
        </div>
      </div>
    </MvpModal>
  );
}

function ConfigurableWorkflowDecisionModal({ application, onClose, onStartPreEnrolment }: { application: MvpApplication; onClose: () => void; onStartPreEnrolment?: () => void }) {
  const { meta, data } = useMvpWorkspace();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const workflow = application.workflow;
  if (!workflow) return null;
  const step = workflow.version.steps.find((item) => item.id === workflow.instance.currentStepId);
  const applicant = data.employees.find((employee) => employee.id === application.employeeId);
  const standard = getApprenticeshipStandard(application.apprenticeshipStandardId);
  const publishedOffers = applicationProgrammeOptions(data, application.employeeId)
    .find((option) => option.standard.id === application.apprenticeshipStandardId)?.offers.filter((offer) => offer.published) ?? [];
  const linkedLearners = data.learnerRecords.filter((record) => record.applicationId === application.id && record.employeeId === application.employeeId && record.recordStatus === "Active");
  const recordedLearner = linkedLearners.length === 1 ? linkedLearners[0] : null;
  const recordedProgramme = recordedLearner ? data.providerProgrammes.find((programme) => programme.id === recordedLearner.programmeId && programme.providerId === recordedLearner.providerId) : null;
  const recordedProvider = recordedLearner ? data.providers.find((provider) => provider.providerId === recordedLearner.providerId) : null;
  const ownApplication = applicant?.email.toLowerCase() === meta?.userEmail.toLowerCase();
  const authorised = workflow.instance.state === "active" && !ownApplication && step?.responsibleRole === meta?.userRole;
  const actions = step?.type === "role_review" ? [{ action: "continue", label: "Continue" }] : step?.type === "role_approval" ? [{ action: "approve", label: "Approve" }] : [];
  if (step?.allowDecline) actions.push({ action: "decline", label: "Decline" });
  if (["role_review", "role_approval"].includes(step?.type ?? "")) actions.splice(actions.length - (step?.allowDecline ? 1 : 0), 0, { action: "request_information", label: "Request information" });

  async function decide(action: string) {
    if (!authorised || busy) return;
    setBusy(true); setError("");
    try {
      if (!note.trim()) throw new Error("A decision note is required.");
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([application.id, application.revision, action, note, meta?.userEmail])));
      const idempotencyKey = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const response = await fetch("/api/levytate-application-workflows", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "transition", transitionAction: action, applicationId: application.id, note, idempotencyKey, expectedLockVersion: workflow!.instance.lockVersion, expectedRevision: application.revision }) });
      const body = await response.json() as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The workflow decision could not be recorded.");
      window.location.reload();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The workflow decision could not be recorded."); setBusy(false); }
  }

  return <MvpModal title={step?.label ?? "Application decision"} eyebrow="Application workflow" onClose={onClose} wide>
    <ApplicationHandoffControls application={application} onStartPreEnrolment={onStartPreEnrolment} />
    <div className="mb-5 border-y border-[#102c3d]/[0.07] py-4"><StageTracker {...applicationTracker(application)} tone="info" /></div>
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2" data-testid="configured-review-context">
      <div className="grid min-w-0 gap-4">
        <ReviewSection title="Applicant">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReviewFact label="Employee" value={displayEmployee(applicant)} />
            <ReviewFact label="Current role" value={applicant?.jobTitle || "Role to confirm"} />
            <ReviewFact label="Team" value={applicant?.department || "Department to confirm"} />
            <ReviewFact label="Site" value={applicant?.site || "Site to confirm"} />
          </div>
        </ReviewSection>
        <ReviewSection title="Applied pathway">
          <p className="text-base font-semibold text-lt-ink">{standard?.title ?? application.apprenticeshipStandardId}</p>
          <p className="mt-1 text-sm text-lt-muted">{standard ? `Level ${standard.level} · ${standard.referenceCode}` : "Recorded standard reference"}</p>
          {recordedLearner ? <div className="mt-4 grid gap-3">
            <ReviewFact label="Recorded programme" value={recordedProgramme?.programmeName || "Programme details no longer available"} />
            <ReviewFact label="Recorded provider" value={recordedProvider?.providerName || "Provider details to confirm"} />
          </div> : <>
            <p className="mt-3 text-sm leading-6 text-lt-secondary">This application records the apprenticeship pathway. The programme and provider are confirmed during pre-enrolment.</p>
            {publishedOffers.length ? <div className="mt-4 border-t border-lt-border pt-3">
              <h4 className="text-sm font-semibold text-lt-ink">Published programme options</h4>
              <ul className="mt-2 grid gap-2">{publishedOffers.map((offer) => <li key={offer.programmeId} className="rounded-lg border border-lt-border bg-white px-3 py-3"><p className="text-sm font-semibold text-lt-ink">{offer.programmeName}</p><p className="mt-1 text-sm text-lt-muted">{offer.providerName}</p></li>)}</ul>
            </div> : <p className="mt-3 text-sm text-lt-muted">No current published provider option is recorded for this pathway. The existing application remains available for review.</p>}
          </>}
        </ReviewSection>
      </div>
      <div className="grid min-w-0 gap-4">
        <ReviewSection title="Employee answers">
          <div className="grid gap-3">
            <AnswerBlock question="Reason and business benefit" answer={application.reason} />
            <AnswerBlock question="Career and development goal" answer={application.careerGoal} />
            <AnswerBlock question="Support and learning time needed" answer={application.supportRequired} />
            {application.managerNote ? <AnswerBlock question="Additional application note" answer={application.managerNote} /> : null}
          </div>
          <p className="mt-3 text-xs leading-5 text-lt-muted">These are the recorded application answers. Your review does not edit them.</p>
        </ReviewSection>
        <ReviewSection title="Your decision">
          <p className="text-sm leading-6 text-lt-muted">Responsible role: <strong>{step?.responsibleRole}</strong>. This decision is recorded against workflow version {workflow.version.version}.</p>
          <label className="mt-4 block text-sm font-semibold text-lt-ink">Decision note<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} className="lt-control mt-2 min-h-28 w-full p-3 text-sm font-normal leading-6" /></label>
          {!authorised ? <p className="mt-4 text-sm text-lt-muted">This step can only be completed by {step?.responsibleRole}.</p> : <div className="mt-4 flex flex-wrap gap-2">{actions.map((item) => <button key={item.action} type="button" disabled={busy} onClick={() => void decide(item.action)} className={`lt-button ${item.action === "decline" ? "lt-danger" : item.action === "request_information" ? "lt-secondary" : "lt-primary"}`}>{item.label}</button>)}</div>}
          {error ? <p role="alert" className="mt-4 text-sm font-semibold text-lt-risk">{error}</p> : null}
        </ReviewSection>
      </div>
    </div>
    {workflow.events?.length ? <section className="mt-6 border-t border-[#102c3d]/[0.07] pt-5"><p className="text-xs font-semibold uppercase tracking-[0.13em] text-lt-muted">Workflow history</p><div className="mt-3 grid gap-2">{workflow.events.map((event) => { const eventStep = workflow.version.steps.find((item) => item.id === event.stepId); return <div key={event.id} className="rounded-xl bg-[#f8fbfa] px-4 py-3"><p className="text-sm font-semibold text-lt-ink">{workflowEventLabel(event.action, eventStep?.label)}</p><p className="mt-1 text-xs text-lt-muted">{new Date(event.createdAt).toLocaleDateString("en-GB")} · {event.actorLabel ?? event.actorRole}</p>{event.note ? <p className="mt-2 text-xs leading-5 text-lt-muted">{event.note}</p> : null}</div>; })}</div></section> : null}
  </MvpModal>;
}

function workflowEventLabel(action: string, stepLabel?: string) {
  if (action === "submit") return "Employee submitted application";
  if (action === "request_information") return `${stepLabel ?? "Review"}: more information requested`;
  if (action === "resubmit") return "Employee resubmitted information";
  if (action === "decline") return `${stepLabel ?? "Application"} declined`;
  return `${stepLabel ?? "Workflow step"} ${action === "approve" ? "approved" : "completed"}`;
}

function ReviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[#102c3d]/[0.07] bg-[#fbfcfb] p-4">
      <h3 className="text-sm font-semibold text-lt-ink">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ReviewFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white px-3.5 py-3 ring-1 ring-[#102c3d]/[0.055]">
      <p className="text-xs font-semibold uppercase tracking-[0.13em] text-lt-muted">{label}</p>
      <p className="mt-1 line-clamp-2 text-sm font-semibold text-lt-secondary">{value}</p>
    </div>
  );
}

function EvidenceItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white px-4 py-3 ring-1 ring-[#102c3d]/[0.06]">
      <p className="text-xs font-semibold text-lt-ink">{label}</p>
      <p className="mt-1 text-sm leading-6 text-lt-muted">{value}</p>
    </div>
  );
}

function AnswerBlock({ question, answer }: { question: string; answer: string }) {
  return (
    <div className="rounded-xl bg-white px-4 py-3 ring-1 ring-[#102c3d]/[0.06]">
      <p className="text-xs font-semibold text-lt-ink">{question}</p>
      <p className="mt-1 text-sm leading-6 text-lt-muted">{answer || "No answer recorded yet."}</p>
    </div>
  );
}

function DecisionButton({ active, onClick, danger = false, disabled = false, children }: { active: boolean; onClick: () => void; danger?: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-10 rounded-xl px-3 py-2 text-xs font-semibold ring-1 transition disabled:opacity-50 ${active
        ? danger
          ? "bg-[#fff0f2] text-lt-risk ring-[#b13b51]/[0.20]"
          : "bg-[#102c3d] text-white ring-[#102c3d]"
        : "bg-white text-lt-muted ring-[#102c3d]/[0.08] hover:text-lt-ink"}`}
    >
      {children}
    </button>
  );
}

function LeadDecisionControls({ application }: { application: MvpApplication }) {
  const { meta, data, updateApplicationStatus } = useMvpWorkspace();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const applicant = data.employees.find((employee) => employee.id === application.employeeId);
  const canDecide = meta?.userRole === "Apprenticeship Lead" && application.currentOwner === "Apprenticeship Lead"
    && reviewableLeadStatuses.includes(application.status) && applicant?.email.toLowerCase() !== meta.userEmail.toLowerCase();
  async function decide(status: RequestStatus) {
    if (busy || !canDecide) return;
    if (!note.trim()) { setError("A decision note is required."); return; }
    setBusy(true); setError("");
    try {
      const result = await updateApplicationStatus(application.id, status, note.trim());
      if (!result.ok) { setError(result.message); return; }
      setSaved(true);
    } catch { setError("The decision could not be confirmed. Your note has been retained; retry the same action."); }
    finally { setBusy(false); }
  }
  if (saved) return <p role="status" className="mb-4 rounded-xl bg-[#eef7f5] p-4 text-sm text-lt-accent">Decision saved.</p>;
  if (!canDecide) return null;
  return <section className="mb-5 rounded-xl border border-[#102c3d]/10 p-4"><h3 className="text-sm font-semibold">Final application review</h3>
    <label className="mt-3 block text-sm">Decision note<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} className="mt-2 min-h-24 w-full rounded-lg border border-[#102c3d]/15 p-3" /></label>
    <div className="mt-3 flex flex-wrap gap-2">{[["Approved for Enrolment", "Final approve"], ["More information requested", "Request information"], ["Declined by Apprenticeship Lead", "Decline"]].map(([status, label]) => <button key={status} type="button" disabled={busy} onClick={() => void decide(status as RequestStatus)} className="min-h-11 rounded-full bg-[#102c3d] px-4 text-sm font-semibold text-white disabled:opacity-50">{label}</button>)}</div>
    {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
  </section>;
}

function ApplicationHandoffControls({ application, onStartPreEnrolment, compact = false }: { application: MvpApplication; onStartPreEnrolment?: () => void; compact?: boolean }) {
  const { data, meta } = useMvpWorkspace();
  if (!["Apprenticeship Lead", "Employer Admin"].includes(meta?.userRole ?? "")) return null;
  const learners = data.learnerRecords.filter(learner => learner.applicationId === application.id && learner.recordStatus === "Active");
  if (learners.length > 1) return compact ? null : <p role="alert" className="mb-4 text-sm text-lt-risk">More than one current learner record is linked. Open Learners to check the records before continuing.</p>;
  const learner = learners[0];
  if (!learner && (application.status !== "Approved for Enrolment" || !onStartPreEnrolment)) return null;
  const controlClass = "inline-flex min-h-10 items-center rounded-full bg-[#102c3d] px-4 text-xs font-semibold text-white";
  const control = learner
    ? <a className={controlClass} href={`/levytate/app?module=Learners&learner=${encodeURIComponent(learner.id)}`}>Open learner record</a>
    : <button type="button" className={controlClass} onClick={onStartPreEnrolment}>Start pre-enrolment</button>;
  if (compact) return control;
  return <section aria-label="Enrolment handoff" className="mb-5 rounded-xl border border-[#102c3d]/10 p-4">
    <h3 className="text-sm font-semibold">{learner ? "Continue the learner journey" : "Ready for pre-enrolment"}</h3>
    <p className="mb-3 mt-2 text-sm leading-6 text-lt-muted">{learner ? "A learner record is already linked to this application. Continue its recorded checks and provider arrangements." : "The application is approved. Select the programme and provider, then complete eligibility and employer checks in the learner record."}</p>
    {control}
  </section>;
}

function ApplicationDetailModal({ application, onClose, onStartPreEnrolment }: { application: MvpApplication; onClose: () => void; onStartPreEnrolment?: () => void }) {
  const { data } = useMvpWorkspace();
  const employee = data.employees.find((item) => item.id === application.employeeId);
  const standard = getApprenticeshipStandard(application.apprenticeshipStandardId);

  return (
    <MvpModal title={displayEmployee(employee)} eyebrow="Application record" onClose={onClose} wide>
      <LeadDecisionControls application={application} />
      <ApplicationHandoffControls application={application} onStartPreEnrolment={onStartPreEnrolment} />
      <div className="mb-5 border-y border-[#102c3d]/[0.07] py-4"><StageTracker {...applicationTracker(application)} tone={application.status === "More information requested" ? "watch" : "info"} exceptionalStatus={application.status.startsWith("Declined") || application.status === "Withdrawn" || application.status === "Cancelled" ? { label: application.status, tone: "risk" } : undefined} /></div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-4 rounded-xl border border-[#102c3d]/[0.07] bg-[#f8fbfa] p-4">
          <section>
            <p className="lt-eyebrow">Application summary</p>
            <h3 className="mt-1 text-lg font-semibold text-lt-ink">{standard?.title ?? application.apprenticeshipStandardId}</h3>
            <p className="mt-2 text-sm leading-6 text-lt-muted">{employee?.jobTitle || "Role to confirm"} · {employee?.department || "Department to confirm"} · {employee?.site || "Site to confirm"}</p>
          </section>
          {application.workflow ? <WorkflowDecisionSummary application={application} /> : application.workflowPreview ? <WorkflowPreviewSummary application={application} /> : null}
          <section>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-accent">Workflow status</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <StatusBadge tone={statusTone(application.status)}>{application.status}</StatusBadge>
              <span className="inline-flex items-center text-xs font-semibold text-lt-muted">Owner: {application.currentOwner}</span>
            </div>
            <p className="mt-3 text-xs leading-5 text-lt-muted">Submitted {application.submittedAt.slice(0, 10)}</p>
          </section>
          <section>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-accent">Business case</p>
            <div className="mt-2 space-y-3 rounded-xl bg-white p-4 ring-1 ring-[#102c3d]/[0.06]">
              <div>
                <p className="text-xs font-semibold text-lt-ink">Reason for interest</p>
                <p className="mt-1 text-sm leading-6 text-lt-muted">{application.reason || "No reason recorded yet."}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-lt-ink">Career goal</p>
                <p className="mt-1 text-sm leading-6 text-lt-muted">{application.careerGoal || "No career goal recorded yet."}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-lt-ink">Support required</p>
                <p className="mt-1 text-sm leading-6 text-lt-muted">{application.supportRequired || "No support needs recorded."}</p>
              </div>
            </div>
          </section>
        </div>

        <section className="rounded-xl border border-[#102c3d]/[0.07] bg-white p-4">
          <p className="lt-eyebrow">Workflow history</p>
          <div className="mt-4 grid gap-3">
            {application.history.map((entry) => (
              <div key={entry.id} className="rounded-xl bg-[#f8fbfa] px-4 py-3 ring-1 ring-[#102c3d]/[0.06]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-lt-ink">{entry.status}</p>
                    <p className="mt-1 text-xs leading-5 text-lt-muted">{entry.note}</p>
                  </div>
                  <span className="text-xs font-semibold text-lt-muted">{entry.owner}</span>
                </div>
                <p className="mt-2 text-xs font-medium text-lt-muted">{entry.createdAt.slice(0, 10)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </MvpModal>
  );
}

function WorkflowDecisionSummary({ application }: { application: MvpApplication }) {
  const step = application.workflow?.version.steps.find((item) => item.id === application.workflow?.instance.currentStepId);
  return <section className="rounded-xl border border-[#087c73]/15 bg-[#eef7f5] p-4"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-accent">Versioned workflow</p><p className="mt-2 text-sm font-semibold text-lt-ink">{step?.label}</p><p className="mt-1 text-xs text-lt-muted">Version {application.workflow?.version.version} · {step?.responsibleRole}</p></section>;
}

function WorkflowPreviewSummary({ application }: { application: MvpApplication }) {
  const version = application.workflowPreview?.version;
  return <section className="rounded-xl border border-[#087c73]/15 bg-[#eef7f5] p-4"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-lt-accent">Configured workflow</p><p className="mt-2 text-sm font-semibold text-lt-ink">Workflow begins when employee submits</p><p className="mt-1 text-xs leading-5 text-lt-muted">The workflow version published at submission will be pinned. Current preview: version {version?.version}.</p></section>;
}

function applicationStage(status: RequestStatus) {
  if (["Approved for Enrolment", "Completed"].includes(status)) return 3;
  if (["Approved by Line Manager", "Submitted to Apprenticeship Lead", "Awaiting Final Approval", "Declined by Apprenticeship Lead"].includes(status)) return 2;
  if (["Submitted to Line Manager", "Awaiting Manager Review", "More information requested", "Declined by Line Manager"].includes(status)) return 1;
  return 0;
}

function applicationTracker(application: MvpApplication) {
  if (application.workflow) {
    const steps = application.workflow.version.steps;
    const index = steps.findIndex((step) => step.id === application.workflow?.instance.currentStepId);
    return { stages: steps.map((step) => step.label), currentIndex: Math.max(0, index) };
  }
  if (application.workflowPreview) {
    return { stages: application.workflowPreview.version.steps.map((step) => step.label), currentIndex: 0 };
  }
  return { stages: ["Employee", "Manager", "Apprenticeship Lead", "Enrolment"], currentIndex: applicationStage(application.status) };
}
