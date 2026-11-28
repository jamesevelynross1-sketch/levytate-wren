"use client";

import { ArrowRight, ChevronDown, Compass } from "lucide-react";
import type { MvpEmployee } from "@/lib/levytate/mvp/workspace";

type GuideTarget = "My Programme" | "My Application" | "My Team" | "Approvals" | "Knowledge";
type EmployeeGuideTarget = "My Programme" | "My Application" | "Knowledge";
type GuideStep<Target extends GuideTarget = GuideTarget> = { title: string; copy: string; action: string; target: Target };

function RoleGuide<Target extends GuideTarget>({ role, summary, steps, initiallyOpen, onNavigate }: {
  role: "employee" | "manager";
  summary: string;
  steps: GuideStep<Target>[];
  initiallyOpen: boolean;
  onNavigate: (target: Target) => void;
}) {
  return <details className="lt-panel group min-w-0" open={initiallyOpen} data-testid={`${role}-getting-started`}>
    <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lt-accent sm:px-6 [&::-webkit-details-marker]:hidden">
      <Compass size={20} className="shrink-0 text-lt-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-lt-ink">Getting started as {role === "employee" ? "an employee" : "a line manager"}</span><span className="mt-1 block text-xs leading-5 text-lt-muted">{summary}</span></span>
      <ChevronDown size={18} className="shrink-0 text-lt-muted transition-transform group-open:rotate-180" aria-hidden="true" />
    </summary>
    <ol className="grid border-t border-lt-border md:grid-cols-3">
      {steps.map((step, index) => <li key={step.title} className="flex min-w-0 flex-col border-b border-lt-border px-5 py-4 last:border-b-0 sm:px-6 md:border-b-0 md:border-r md:last:border-r-0">
        <div className="flex items-start gap-2.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-lt-soft text-xs font-semibold text-lt-accent" aria-hidden="true">{index + 1}</span><h3 className="pt-0.5 text-sm font-semibold text-lt-ink">{step.title}</h3></div>
        <p className="mb-3 mt-2 text-sm leading-6 text-lt-secondary">{step.copy}</p>
        <button type="button" onClick={() => onNavigate(step.target)} className="mt-auto flex min-h-11 items-center gap-2 self-start rounded-lg py-2 text-left text-sm font-semibold text-lt-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lt-accent">{step.action}<ArrowRight size={14} className="shrink-0" aria-hidden="true" /></button>
      </li>)}
    </ol>
  </details>;
}

export function EmployeeGettingStarted({ employee, managerLabel, programmeAvailable, hasApplication, configurableWorkflow, onNavigate }: {
  employee: MvpEmployee | null;
  managerLabel: string;
  programmeAvailable: boolean;
  hasApplication: boolean;
  configurableWorkflow: boolean;
  onNavigate: (target: EmployeeGuideTarget) => void;
}) {
  const linked = Boolean(employee);
  const managerAssigned = Boolean(employee?.managerId);
  const summary = !linked ? "Your account needs an active employee record before you can apply."
    : !managerAssigned ? "Your account is linked. Your Apprenticeship Lead needs to confirm your manager."
      : `${employee?.jobTitle || "Role to confirm"} · Line manager: ${managerLabel}`;
  const canPrepare = linked && managerAssigned && programmeAvailable;
  const steps: GuideStep<EmployeeGuideTarget>[] = [
    { title: "Explore your programmes", copy: programmeAvailable
      ? "Review your employer's published programmes, compare the details and check how they fit your role."
      : "Browse your employer's programme options. Your Apprenticeship Lead confirms a suitable pathway for your role before you apply.", action: linked ? "Explore programmes" : "Read employee guidance", target: linked ? "My Programme" : "Knowledge" },
    { title: "Prepare one application", copy: hasApplication
      ? "Your application is already recorded. Open it to see your answers, current stage and the next person responsible."
      : !managerAssigned ? "Ask your Apprenticeship Lead to check your account and manager assignment. You can review programme guidance while this is arranged."
        : "Explain the benefit to your role and the support you need. Save a draft and submit when you are ready.", action: hasApplication ? "Open my application" : canPrepare ? "Prepare application" : "Read application guidance", target: hasApplication || canPrepare ? "My Application" : "Knowledge" },
    { title: "Follow the next decision", copy: configurableWorkflow
      ? "Your application follows your employer's published review steps. My Application shows the current stage and owner."
      : "Your manager reviews fit and learning time, then your Apprenticeship Lead gives the final decision before enrolment checks.", action: hasApplication ? "Track my application" : "Understand the process", target: hasApplication ? "My Application" : "Knowledge" },
  ];
  return <RoleGuide role="employee" summary={summary} steps={steps} initiallyOpen={!hasApplication} onNavigate={onNavigate} />;
}

export function ManagerGettingStarted({ manager, directReportCount, awaitingReviewCount, configurableWorkflow, onNavigate }: {
  manager: MvpEmployee | null;
  directReportCount: number;
  awaitingReviewCount: number;
  configurableWorkflow: boolean;
  onNavigate: (target: GuideTarget) => void;
}) {
  const summary = !manager ? "Your account needs one active People record before your team can be shown."
    : !directReportCount ? "Your account is linked. Your Apprenticeship Lead needs to assign your direct reports."
      : `${directReportCount} active direct report${directReportCount === 1 ? "" : "s"} · ${awaitingReviewCount} application${awaitingReviewCount === 1 ? "" : "s"} awaiting your review`;
  const teamReady = Boolean(manager && directReportCount);
  const steps: GuideStep[] = [
    { title: "Know your team", copy: teamReady
      ? "My Team shows your assigned direct reports, their current applications and recorded apprenticeship journeys."
      : "Your Apprenticeship Lead manages People records and manager assignments. Ask them to check your team if someone is missing.", action: manager ? "Open my team" : "Read manager guidance", target: manager ? "My Team" : "Knowledge" },
    { title: "Make a considered decision", copy: configurableWorkflow
      ? "Review the employee's goal, role fit, protected learning time and support. Record the review or decision requested by your employer's workflow."
      : "Review the employee's goal, role fit, protected learning time and support. Approve, ask for more information or decline with a clear reason.", action: teamReady ? "Open approvals" : "Read review guidance", target: teamReady ? "Approvals" : "Knowledge" },
    { title: "Support the next step", copy: configurableWorkflow
      ? "Your decision moves the application through your employer's published workflow. Keep supporting the employee's development along the way."
      : "Manager approval sends the application to the Apprenticeship Lead for final review. It does not enrol the employee or start training.", action: teamReady ? "View team journeys" : "Understand the process", target: teamReady ? "My Team" : "Knowledge" },
  ];
  return <RoleGuide role="manager" summary={summary} steps={steps} initiallyOpen={!teamReady} onNavigate={onNavigate} />;
}
