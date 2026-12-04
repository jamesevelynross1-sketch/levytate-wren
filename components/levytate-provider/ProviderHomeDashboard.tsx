import Link from "next/link";
import { ArrowRight, BookOpenText, CheckCircle2, ClipboardCheck, Clock3, FileText, UsersRound } from "lucide-react";
import { ProviderAppShell } from "@/components/levytate-provider/ProviderAppShell";
import type { ProviderDeliveryWorkspace } from "@/lib/levytate/provider-delivery";
import type { ProviderHandoffItem, ProviderShowcaseEntry } from "@/lib/levytate/provider-collaboration";

type Props = {
  delivery: ProviderDeliveryWorkspace;
  showcases: ProviderShowcaseEntry[];
  handoffs: ProviderHandoffItem[];
  collaborationAvailable: boolean;
};

function Metric({ label, value, subtext }: { label: string; value: number; subtext: string }) {
  return (
    <div className="lt-provider__metric">
      <p className="lt-provider__metric-label text-xs font-medium text-lt-muted">{label}</p>
      <p className="lt-provider__metric-value mt-3 text-3xl font-semibold tracking-[-0.045em] tabular-nums">{value}</p>
      <p className="lt-provider__metric-copy mt-1 text-xs leading-5 text-lt-muted">{subtext}</p>
    </div>
  );
}

function DateLabel({ value }: { value: string | null | undefined }) {
  if (!value) return <>Date to confirm</>;
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? <time dateTime={value}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date)}</time>
    : <>Date to confirm</>;
}

export function ProviderHomeDashboard({ delivery, showcases, handoffs, collaborationAvailable }: Props) {
  const employers = delivery.employers;
  const learners = employers.flatMap((employer) => employer.learners);
  const updates = employers.flatMap((employer) => employer.updates);
  const pendingReports = updates.filter((item) => item.status === "pending");
  const outstanding = handoffs.filter((item) => item.decision === null);
  const programmeCount = new Set(employers.flatMap((employer) => employer.programmes.map((item) => item.id))).size;
  const recent = [...updates].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, 4);
  const orderedShowcases = [...showcases].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3);

  return (
    <ProviderAppShell
      testId="provider-home-dashboard"
      providerName={delivery.provider.name}
      memberRole={delivery.provider.memberRole}
      active="overview"
      title="Overview"
      description="Your programmes, applications and learners in one clear view."
      collaborationAvailable={collaborationAvailable}
      actions={<Link href="/levytate/provider/delivery" className="lt-provider__primary">Record progress <ArrowRight size={16} aria-hidden="true" /></Link>}
    >
      <section aria-label="Provider activity" className="lt-provider__metrics grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Assigned learners" value={learners.length} subtext="Currently enrolled" />
        <Metric label="Programmes" value={programmeCount} subtext="Selected by employers" />
        <Metric label="Applications to review" value={outstanding.length} subtext="Ready for your response" />
        <Metric label="Reports awaiting review" value={pendingReports.length} subtext="With employers for approval" />
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <section className="lt-provider__card min-w-0" aria-labelledby="provider-action-heading">
          <div className="lt-provider__card-head">
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2"><ClipboardCheck size={18} className="mt-0.5 shrink-0 text-lt-accent" aria-hidden="true" /><h2 id="provider-action-heading" className="text-base font-semibold">Needs attention</h2></div>
              <p className="mt-1.5 text-xs text-lt-muted">Employer-approved applications awaiting your next step.</p>
            </div>
            {collaborationAvailable ? <Link className="lt-provider__inline" href="/levytate/provider/collaboration?tab=handoffs">All applications <ArrowRight size={15} /></Link> : null}
          </div>
          {collaborationAvailable && outstanding.length ? (
            <div className="divide-y divide-lt-border">
              {outstanding.slice(0, 4).map((item) => (
                <div key={item.organisationId + item.learnerRecordId} className="lt-provider__data-row">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="lt-provider__row-icon"><UsersRound size={17} aria-hidden="true" /></div>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{item.learnerName}</p>
                      <p className="mt-0.5 text-xs text-lt-muted">{item.programmeName}</p>
                      <p className="mt-0.5 text-xs text-lt-muted">{item.employerName} · Start <DateLabel value={item.expectedStartDate}/></p>
                    </div>
                  </div>
                  <Link className="lt-provider__small-action" href="/levytate/provider/collaboration?tab=handoffs">Review <ArrowRight size={14} /></Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-5 py-10 sm:px-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 size={21} className="shrink-0 text-lt-accent" />
                <div><p className="text-sm font-semibold">You’re up to date</p>
                  <p className="mt-1 text-sm leading-6 text-lt-muted">{collaborationAvailable ? "There are no new onboarding decisions to make." : "Applications become available once your provider is connected to an employer."}</p></div>
              </div>
            </div>
          )}
          <p className="border-t border-lt-border px-5 py-3 text-xs text-lt-muted sm:px-6">Employer approval is not yet an enrolment or levy commitment.</p>
        </section>

        <section className="lt-provider__card min-w-0" aria-labelledby="provider-programme-heading">
          <div className="lt-provider__card-head">
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2"><BookOpenText size={18} className="mt-0.5 shrink-0 text-lt-accent" aria-hidden="true" /><h2 id="provider-programme-heading" className="text-base font-semibold">Your programmes</h2></div>
              <p className="mt-1.5 text-xs text-lt-muted">Keep your offer current for employer decisions.</p>
            </div>
            {collaborationAvailable ? <Link className="lt-provider__inline" href="/levytate/provider/collaboration">Manage <ArrowRight size={15}/></Link> : null}
          </div>
          <div className="divide-y divide-lt-border">
            {orderedShowcases.map((item) => (
              <div key={item.id} className="lt-provider__data-row">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{item.content.title}</p>
                  <p className="mt-1 text-xs text-lt-muted">{item.content.standardId} · {item.content.marketingLinks.length} resources</p>
                </div>
                <span className="lt-provider__status">{item.status === "submitted" ? "In review" : "Draft"}</span>
              </div>
            ))}
            {!orderedShowcases.length && <p className="px-5 py-8 text-sm text-lt-muted sm:px-6">No programme details to display yet.</p>}
          </div>
          {collaborationAvailable && <div className="border-t border-lt-border px-5 py-4 sm:px-6"><Link href="/levytate/provider/collaboration" className="lt-provider__inline">Add or edit a programme <ArrowRight size={15}/></Link></div>}
        </section>
      </div>

      <section aria-labelledby="provider-latest-heading" className="lt-provider__card mt-5">
        <div className="lt-provider__card-head">
          <div>
            <div className="flex items-center gap-2"><Clock3 size={18} className="mt-0.5 shrink-0 text-lt-accent" aria-hidden="true" /><h2 id="provider-latest-heading" className="text-base font-semibold">Latest learner updates</h2></div>
            <p className="mt-1.5 text-xs text-lt-muted">Reports you’ve shared with employers.</p>
          </div>
          <Link href="/levytate/provider/delivery" className="lt-provider__inline">Learner workspace <ArrowRight size={15}/></Link>
        </div>
        {recent.length ? <div className="divide-y divide-lt-border">
          {recent.map((item) => (
            <div key={item.id} className="lt-provider__data-row">
              <div className="flex min-w-0 items-start gap-3">
                <div className="lt-provider__row-icon"><FileText size={17}/></div>
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{item.kind === "learner_progress" ? "Learner progress" : "Programme note"}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-lt-muted">
                    {item.kind === "learner_progress" && "summary" in item.payload
                      ? item.payload.summary : "deliveryNote" in item.payload ? item.payload.deliveryNote : "Provider report"}
                  </p>
                </div>
              </div>
              <span className="lt-provider__status">{item.status === "pending" ? "Awaiting review" : item.status}</span>
            </div>
          ))}
        </div> : <p className="px-5 py-8 text-sm text-lt-muted sm:px-6">No progress updates yet. Select a learner to record your first update.</p>}
      </section>
    </ProviderAppShell>
  );
}
