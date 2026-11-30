import Link from "next/link";
import {
  ArrowRight, BookOpenText, CheckCircle2, ClipboardCheck, Clock3,
  FileText, GraduationCap, LayoutDashboard, ShieldCheck, UsersRound,
} from "lucide-react";
import { LevyTateLogo } from "@/components/levytate-demo/PlatformShell";
import type { ProviderDeliveryWorkspace } from "@/lib/levytate/provider-delivery";
import type { ProviderHandoffItem, ProviderShowcaseEntry } from "@/lib/levytate/provider-collaboration";

type Props = {
  delivery: ProviderDeliveryWorkspace;
  showcases: ProviderShowcaseEntry[];
  handoffs: ProviderHandoffItem[];
  collaborationAvailable: boolean;
};

const nav = [
  { title: "Programmes & marketing", summary: "Create programme profiles, present delivery strengths and shape employer choices.", href: "/levytate/provider/collaboration", icon: BookOpenText },
  { title: "Resource library", summary: "Keep brochures, course guides, case studies and video links organised by programme.", href: "/levytate/provider/collaboration?tab=resources", icon: FileText },
  { title: "Applications & onboarding", summary: "Acknowledge employer-approved applications or ask for the information needed to proceed.", href: "/levytate/provider/collaboration?tab=handoffs", icon: ClipboardCheck },
  { title: "Learners & progress", summary: "Record progress evidence, next reviews and programme notes for employer consideration.", href: "/levytate/provider/delivery", icon: GraduationCap },
] as const;

function Metric({ label, value, detail, icon: Icon }: {
  label: string; value: number; detail: string; icon: typeof UsersRound;
}) {
  return (
    <div className="lt-panel min-w-0 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-lt-muted">{label}</span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e9f4ef] text-lt-accent"><Icon size={18} strokeWidth={1.8} /></span>
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-lt-ink tabular-nums">{value}</p>
      <p className="mt-1 text-xs leading-5 text-lt-muted">{detail}</p>
    </div>
  );
}

function DateLabel({ date }: { date: string | null | undefined }) {
  if (!date) return <span>Not yet specified</span>;
  const time = new Date(date);
  if (!Number.isFinite(time.getTime())) return <span>To confirm</span>;
  return <time dateTime={date}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(time)}</time>;
}

export function ProviderHomeDashboard({ delivery, showcases, handoffs, collaborationAvailable }: Props) {
  const employers = delivery.employers;
  const learners = employers.flatMap((employer) => employer.learners.map((learner) => ({ ...learner, employerName: employer.name, employerId: employer.id })));
  const updates = employers.flatMap((employer) => employer.updates);
  const pending = updates.filter((update) => update.status === "pending").length;
  const awaitingHandoff = handoffs.filter((handoff) => handoff.decision === null);
  const programmeCount = new Set(employers.flatMap((employer) => employer.programmes.map((programme) => programme.id))).size;
  const sortedShowcases = [...showcases].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const latestUpdates = [...updates].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, 3);

  return (
    <main data-testid="provider-home-dashboard" className="lt-design min-h-screen bg-lt-canvas text-lt-ink">
      <header className="lt-topbar">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/levytate/provider" aria-label="LevyTate provider overview"><LevyTateLogo className="[--levytate-logo-size:2.35rem]" /></Link>
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden max-w-60 truncate text-xs font-semibold text-lt-secondary sm:block">{delivery.provider.name}</span>
            <span className="rounded-full border border-[#b1d9cc] bg-[#eaf5f1] px-3 py-2 text-xs font-semibold text-lt-accent">Provider workspace</span>
            <form action="/api/levytate-provider/logout" method="post">
              <button type="submit" className="min-h-10 rounded-full border border-lt-border bg-white px-4 text-xs font-semibold text-lt-secondary transition hover:bg-[#f3f7f5]">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 sm:py-9">
        <section className="lt-hero relative overflow-hidden p-6 sm:p-8">
          <div className="relative z-10 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-[0.08em] text-[#b8e1d3]">
              <LayoutDashboard size={16} /> PROVIDER OVERVIEW
              <span className="rounded-full border border-white/20 px-3 py-1 normal-case tracking-normal text-white/80">Protected demo</span>
            </div>
            <h1 className="mt-4 text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">Everything you need to deliver, in one place.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-white/80">Manage the programmes employers choose, respond to approved learner handoffs and keep progress moving. Your updates are shared only with authorised employers.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-medium text-white/85">
              <ShieldCheck size={16} className="text-[#b8e1d3]" />
              <span>{delivery.provider.memberRole}</span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span>{employers.length} connected employer{employers.length === 1 ? "" : "s"}</span>
            </div>
          </div>
        </section>

        <section aria-label="Your provider activity" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Assigned learners" value={learners.length} detail="Employer-authorised enrolled learners" icon={UsersRound} />
          <Metric label="Selected programmes" value={programmeCount} detail="Across connected employers" icon={BookOpenText} />
          <Metric label="Onboarding handoffs" value={awaitingHandoff.length} detail="Awaiting your first response" icon={ClipboardCheck} />
          <Metric label="Reports awaiting review" value={pending} detail="Submitted to employers" icon={Clock3} />
        </section>

        <section aria-labelledby="provider-work-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="provider-work-heading" className="text-xl font-semibold tracking-[-0.02em]">Your workspace</h2>
              <p className="mt-1 text-sm text-lt-muted">Choose a task to continue the shared apprenticeship journey.</p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {nav.filter((item) => collaborationAvailable || item.href === "/levytate/provider/delivery").map(({ title, summary, href, icon: Icon }) => (
              <Link href={href} key={href} className="group lt-panel flex min-w-0 flex-col p-5 transition hover:-translate-y-0.5 hover:border-[#72b6a5] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168b80]">
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#e9f4ef] text-lt-accent"><Icon size={21} strokeWidth={1.7} /></span>
                  <ArrowRight className="text-lt-accent transition group-hover:translate-x-1" size={19} />
                </div>
                <h3 className="mt-4 text-base font-semibold">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-lt-muted">{summary}</p>
                <span className="mt-4 text-xs font-semibold text-lt-accent">Open workspace</span>
              </Link>
            ))}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
          <section className="lt-panel min-w-0 p-5 sm:p-6" aria-labelledby="handoffs-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="handoffs-heading" className="text-lg font-semibold">Onboarding handoffs</h2>
                <p className="mt-1 text-xs leading-5 text-lt-muted">Approved by the employer; not yet an enrolment or levy commitment.</p>
              </div>
              {collaborationAvailable ? <Link href="/levytate/provider/collaboration?tab=handoffs" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-lt-accent">View all <ArrowRight size={15} /></Link> : null}
            </div>
            {collaborationAvailable ? (
              <div className="mt-5 space-y-3">
                {handoffs.slice(0, 4).map((item) => (
                  <div key={item.organisationId + item.learnerRecordId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lt-border bg-white p-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{item.learnerName}</p>
                      <p className="mt-1 text-xs text-lt-muted">{item.employerName} · {item.programmeName}</p>
                      <p className="mt-1 text-xs text-lt-muted">Planned start: <DateLabel date={item.expectedStartDate} /></p>
                    </div>
                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${item.decision === null ? "bg-[#fff3dd] text-[#885c12]" : item.decision === "accepted_for_onboarding" ? "bg-[#eaf5f1] text-lt-accent" : "bg-[#f1f3f5] text-lt-secondary"}`}>
                      {item.decision === null ? "Needs response" : item.decision === "accepted_for_onboarding" ? "Accepted for onboarding" : item.decision === "more_information_required" ? "Information requested" : "Unable to proceed"}
                    </span>
                  </div>
                ))}
                {!handoffs.length && <p className="rounded-xl border border-dashed border-lt-border p-5 text-sm text-lt-muted">No employer-approved onboarding handoffs are awaiting action.</p>}
              </div>
            ) : <p className="mt-5 text-sm text-lt-muted">Onboarding handoffs have not been enabled for this workspace.</p>}
          </section>

          <section className="lt-panel min-w-0 p-5 sm:p-6" aria-labelledby="programmes-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="programmes-heading" className="text-lg font-semibold">Programme showcase</h2>
                <p className="mt-1 text-xs leading-5 text-lt-muted">Provider-authored information, separately reviewed before publication.</p>
              </div>
              {collaborationAvailable ? <Link href="/levytate/provider/collaboration" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-lt-accent">Manage <ArrowRight size={15}/></Link> : null}
            </div>
            {collaborationAvailable ? (
              <div className="mt-5 space-y-3">
                {sortedShowcases.slice(0, 4).map((entry) => (
                  <div key={entry.id} className="rounded-xl border border-lt-border bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0"><p className="text-sm font-semibold">{entry.content.title}</p>
                        <p className="mt-1 text-xs text-lt-muted">{entry.content.standardId} · {entry.content.marketingLinks.length} linked resource{entry.content.marketingLinks.length === 1 ? "" : "s"}</p>
                      </div>
                      <span className="rounded-full bg-[#eff3f5] px-2.5 py-1 text-xs font-semibold text-lt-secondary">{entry.status === "submitted" ? "Submitted for review" : "Draft"}</span>
                    </div>
                  </div>
                ))}
                {!sortedShowcases.length && <p className="rounded-xl border border-dashed border-lt-border p-5 text-sm text-lt-muted">Add your first programme profile to showcase learner support, delivery options and employer outcomes.</p>}
              </div>
            ) : <p className="mt-5 text-sm text-lt-muted">Programme editing has not been enabled for this workspace.</p>}
          </section>
        </div>

        <section className="lt-panel p-5 sm:p-6" aria-labelledby="activity-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 id="activity-heading" className="text-lg font-semibold">Latest delivery activity</h2>
              <p className="mt-1 text-xs text-lt-muted">Updates remain provider-reported until the employer accepts them.</p></div>
            <Link href="/levytate/provider/delivery" className="inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-lt-accent">Add a progress note <ArrowRight size={15}/></Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {latestUpdates.length ? latestUpdates.map((update) => (
              <div key={update.id} className="min-w-0 rounded-xl border border-lt-border bg-white p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-lt-secondary"><FileText size={15} />{update.kind === "learner_progress" ? "Learner progress" : "Programme update"}</p>
                <p className="mt-3 line-clamp-3 text-sm leading-6">{update.kind === "learner_progress" && "summary" in update.payload ? update.payload.summary : "deliveryNote" in update.payload ? update.payload.deliveryNote : "Provider report"}</p>
                <div className="mt-4 flex items-center justify-between gap-2 text-xs text-lt-muted"><DateLabel date={update.reportDate} />
                  <span className="flex items-center gap-1 font-semibold capitalize">{update.status === "accepted" ? <CheckCircle2 size={14} className="text-lt-accent" /> : null}{update.status}</span>
                </div>
              </div>
            )) : <div className="md:col-span-3 rounded-xl border border-dashed border-lt-border p-6">
              <p className="text-sm font-semibold">Ready for your first progress update</p>
              <p className="mt-1 text-sm text-lt-muted">Use an enrolled learner or selected programme to submit an evidenced update to an authorised employer.</p>
            </div>}
          </div>
        </section>
        <p className="flex items-start gap-2 text-xs leading-6 text-lt-muted">
          <ShieldCheck className="mt-0.5 shrink-0" size={16} />
          Provider content and progress are attributed to your account. LevyTate does not change employer decisions, official funding or a learner record without the appropriate employer workflow.
        </p>
      </div>
    </main>
  );
}
