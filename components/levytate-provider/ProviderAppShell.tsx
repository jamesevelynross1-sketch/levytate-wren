import Link from "next/link";
import type { ReactNode } from "react";
import {
  BookOpenText, ClipboardCheck, FileText, LayoutDashboard,
  LogOut, ShieldCheck, UsersRound,
} from "lucide-react";
import { LevyTateLogo } from "@/components/levytate-demo/PlatformShell";

export type ProviderArea = "overview" | "programmes" | "applications" | "learners" | "resources";

type Props = {
  providerName: string;
  memberRole: string;
  active: ProviderArea;
  title: string;
  description: string;
  children?: ReactNode;
  actions?: ReactNode;
  collaborationAvailable?: boolean;
  testId?: string;
};

const sections = [
  { key: "overview", label: "Overview", href: "/levytate/provider", icon: LayoutDashboard },
  { key: "programmes", label: "Programmes", href: "/levytate/provider/collaboration", icon: BookOpenText },
  { key: "applications", label: "Applications", href: "/levytate/provider/collaboration?tab=handoffs", icon: ClipboardCheck },
  { key: "learners", label: "Learners", href: "/levytate/provider/delivery", icon: UsersRound },
  { key: "resources", label: "Resources", href: "/levytate/provider/collaboration?tab=resources", icon: FileText },
] as const;

export function ProviderAppShell({
  providerName, memberRole, active, title, description, children, actions,
  collaborationAvailable = true, testId,
}: Props) {
  const visible = sections.filter((section) =>
    collaborationAvailable || section.key === "overview" || section.key === "learners"
  );
  const navigation = (mobile: boolean) => visible.map(({ key, label, href, icon: Icon }) => (
    <Link
      key={key}
      href={href}
      aria-current={active === key ? "page" : undefined}
      className={"lt-provider__link " + (mobile ? "lt-provider__mobile-link " : "")}
    >
      <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
      <span>{label}</span>
    </Link>
  ));

  return (
    <main data-testid={testId} className="lt-design lt-provider min-h-screen">
      <div className="lt-provider__frame">
        <aside className="lt-provider__sidebar" aria-label="Provider workspace sidebar">
          <div className="lt-provider__brand">
            <Link href="/levytate/provider" aria-label="Go to provider overview">
              <LevyTateLogo className="[--levytate-logo-size:2.5rem]" />
            </Link>
            <span className="mt-3 block text-xs font-medium text-lt-muted">Provider workspace</span>
          </div>
          <nav aria-label="Provider main navigation" className="lt-provider__navigation">
            <p className="lt-provider__nav-caption">WORKSPACE</p>
            {navigation(false)}
          </nav>
          <div className="lt-provider__account">
            <div className="flex min-w-0 items-center gap-3">
              <span className="lt-provider__avatar" aria-hidden="true">{providerName.charAt(0).toUpperCase() || "P"}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" title={providerName}>{providerName}</p>
                <p className="mt-0.5 text-xs text-lt-muted">{memberRole}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-lt-muted"><ShieldCheck size={15} aria-hidden="true" /> Private provider access</div>
            <form action="/api/levytate-provider/logout" method="post" className="mt-4">
              <button type="submit" className="lt-provider__signout"><LogOut size={16} aria-hidden="true" /> Sign out</button>
            </form>
          </div>
        </aside>

        <div className="lt-provider__main">
          <div className="lt-provider__mobile-top">
            <Link href="/levytate/provider" aria-label="Go to provider overview">
              <LevyTateLogo className="[--levytate-logo-size:2.1rem]" />
            </Link>
            <form action="/api/levytate-provider/logout" method="post">
              <button type="submit" className="lt-provider__mobile-signout">Sign out</button>
            </form>
          </div>
          <nav aria-label="Provider mobile navigation" className="lt-provider__mobile-nav">
            {navigation(true)}
          </nav>
          <div className="lt-provider__content">
            <header className="lt-provider__pagehead">
              <div className="min-w-0">
                <p className="lt-provider__breadcrumb">Provider workspace <span aria-hidden="true">/</span> {title}</p>
                <h1 className="lt-provider__title">{title}</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-lt-muted">{description}</p>
              </div>
              {actions ? <div className="lt-provider__page-actions">{actions}</div> : null}
            </header>
            <div className="lt-provider__body">{children}</div>
            <footer className="lt-provider__footer">
              <span className="flex min-w-0 flex-1 items-start gap-2"><ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" /><span>Only authorised employer relationships are shared. Provider updates require employer review.</span></span>
              <span className="ml-auto whitespace-nowrap text-lt-muted">LevyTate · Demo</span>
            </footer>
          </div>
        </div>
      </div>
    </main>
  );
}
