"use client";

import type { ReactNode } from "react";
import Image from "next/image";

export type PlatformNavSection = {
  title: string;
  items: string[];
};

type PlatformShellProps = {
  tenantName: string;
  tenantLabel: string;
  activeItem?: string;
  navSections: PlatformNavSection[];
  topBar: ReactNode;
  children: ReactNode;
  sideRail?: ReactNode;
};

export function PlatformShell({ tenantName, tenantLabel, activeItem = "Dashboard", navSections, topBar, children, sideRail }: PlatformShellProps) {
  return (
    <main className="lt-design min-h-screen bg-[#f5f7f6] text-[#102c3d]">
      <div className="grid min-h-screen lg:grid-cols-[296px_minmax(0,1fr)]">
        <PlatformSidebar tenantName={tenantName} tenantLabel={tenantLabel} activeItem={activeItem} navSections={navSections} />
        <div className="min-w-0">
          {topBar}
          <div className={`mx-auto grid w-full max-w-[1600px] gap-5 px-5 py-5 sm:px-7 lg:px-8 ${sideRail ? "2xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
            <section className="min-w-0 space-y-5">{children}</section>
            {sideRail ? <aside className="grid h-fit gap-4 2xl:sticky 2xl:top-7">{sideRail}</aside> : null}
          </div>
        </div>
      </div>
    </main>
  );
}

export function PlatformTopBar({
  tenantName,
  tenantSubtitle,
  controlsOnly = false,
  children,
}: {
  tenantName: string;
  tenantSubtitle: string;
  controlsOnly?: boolean;
  children: ReactNode;
}) {
  if (controlsOnly) {
    return (
      <header className="sticky top-0 z-30 border-b border-[#102c3d]/[0.08] bg-white/92 shadow-[0_1px_0_rgba(16,44,61,0.02)] backdrop-blur-xl">
        <div className="mx-auto flex w-full min-w-0 max-w-[1600px] flex-wrap items-center gap-3 px-5 py-2 sm:px-7 lg:px-8">
          {children}
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#102c3d]/[0.08] bg-white/92 shadow-[0_1px_0_rgba(16,44,61,0.02)] backdrop-blur-xl">
      <div className="mx-auto grid max-w-[1600px] gap-4 px-5 py-3.5 sm:px-7 lg:px-8 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <div className="flex min-w-0 flex-wrap items-center gap-4 sm:gap-5">
          <LevyTateLogo className="[--levytate-logo-size:2.55rem] sm:[--levytate-logo-size:2.9rem]" />
          <div className="hidden h-9 w-px shrink-0 bg-[#102c3d]/10 sm:block" />
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
            <PortakabinLogoBadge tenantName={tenantName} />
            <div className="min-w-0 border-l border-[#102c3d]/10 pl-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#0b6f63]">Employer environment</p>
              <p className="truncate text-sm font-semibold text-[#102c3d]">Powered by LevyTate</p>
              <p className="sr-only">{tenantSubtitle}</p>
            </div>
          </div>
        </div>
        {children}
      </div>
    </header>
  );
}

function PortakabinLogoBadge({ tenantName }: { tenantName: string }) {
  return (
    <Image src="/brand/portakabin-logo.svg" alt={tenantName} width={1024} height={512} priority className="h-[40px] w-auto rounded-lg object-contain sm:h-[44px]" />
  );
}

export function PlatformPanel({
  eyebrow,
  title,
  actions,
  children,
  className = "",
}: {
  eyebrow?: string;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-[1rem] border border-[#102c3d]/[0.065] bg-white p-4 shadow-[0_10px_28px_rgba(16,44,61,0.045)] ${className}`}>
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          {eyebrow ? <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#c95568]">{eyebrow}</p> : null}
          <h2 className={`${eyebrow ? "mt-1 " : ""}break-words text-lg font-semibold leading-6 tracking-[-0.01em] text-[#102c3d]`}>{title}</h2>
        </div>
        {actions ? <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:justify-end">{actions}</div> : null}
      </div>
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

export function PlatformMetric({ label, value, copy }: { label: string; value: string | number; copy?: string }) {
  return (
    <article className="flex h-full min-w-0 flex-col rounded-[1rem] border border-[#102c3d]/[0.06] bg-white p-3.5 shadow-[0_8px_20px_rgba(16,44,61,0.04)]">
      <p className="min-h-8 break-words text-xs font-medium leading-4 text-[#102c3d]/48">{label}</p>
      <p className="mt-1.5 break-words text-2xl tabular-nums font-semibold tracking-[-0.025em] text-[#102c3d]">{value}</p>
      {copy ? <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#102c3d]/54">{copy}</p> : null}
    </article>
  );
}

export function PlatformButton({
  children,
  onClick,
  variant = "dark",
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "dark" | "soft" | "amber" | "coral";
  className?: string;
}) {
  const variants = {
    dark: "bg-[#102c3d] text-white shadow-[0_10px_22px_rgba(16,44,61,0.12)] hover:bg-[#17394d]",
    soft: "bg-[#f5f7f3] text-[#102c3d] ring-1 ring-[#102c3d]/[0.06] hover:bg-white",
    amber: "bg-[#fff3bb] text-[#7b6100] ring-1 ring-[#8a6a00]/[0.08]",
    coral: "bg-[#ffe4e9] text-[#ad344e] ring-1 ring-[#bf4159]/[0.08]",
  };

  return (
    <button onClick={onClick} className={`inline-flex min-h-11 min-w-0 max-w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold leading-5 [&>svg]:shrink-0 transition duration-200 hover:-translate-y-0.5 focus:outline-none focus:ring-4 focus:ring-[#159b8f]/15 ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
}

function PlatformSidebar({ tenantName, tenantLabel, activeItem, navSections }: { tenantName: string; tenantLabel: string; activeItem: string; navSections: PlatformNavSection[] }) {
  return (
    <aside className="hidden border-r border-[#102c3d]/10 bg-white px-4 py-5 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
      <div className="flex items-center px-2">
        <LevyTateLogo className="[--levytate-logo-size:2.65rem]" />
      </div>

      <div className="mt-5 rounded-2xl border border-[#102c3d]/[0.06] bg-[#ffd200] px-4 py-3 text-[#102c3d] shadow-[0_14px_30px_rgba(16,44,61,0.08)]">
        <p className="text-base font-semibold tracking-tight">{tenantName}</p>
        <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#102c3d]/62">{tenantLabel}</p>
      </div>

      <nav className="mt-5 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {navSections.map((section) => (
          <div key={section.title}>
            <p className="px-2 text-[10px] font-medium uppercase tracking-[0.16em] text-[#102c3d]/34">{section.title}</p>
            <div className="mt-1.5 grid gap-1">
              {section.items.map((item) => {
                const active = item === activeItem;
                return (
                  <button
                    key={item}
                    className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-sm font-medium transition ${
                      active ? "bg-[#f0f5ed] text-[#102c3d] shadow-[inset_3px_0_0_#159b8f]" : "text-[#102c3d]/58 hover:bg-[#f8faf4] hover:text-[#102c3d]"
                    }`}
                  >
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[10px] font-semibold ${active ? "bg-white text-[#159b8f]" : "bg-[#f8faf4] text-[#102c3d]/46"}`}>
                      {item.split(" ").map((word) => word[0]).join("").slice(0, 2)}
                    </span>
                    <span className="truncate">{item}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-5 rounded-2xl bg-[#f8faf4] px-4 py-3">
        <p className="text-xs font-semibold text-[#102c3d]">Powered by LevyTate</p>
        <p className="mt-1 text-xs leading-5 text-[#102c3d]/52">Reusable apprenticeship operating system.</p>
      </div>
    </aside>
  );
}

export function LevyTateLogo({ className = "" }: { className?: string }) {
  return (
    <>
      <style>{`
        @font-face {
          font-family: "Cherry Bomb One";
          src: url("/fonts/cherry-bomb-one-latin.woff2") format("woff2");
          font-style: normal;
          font-weight: 400;
          font-display: swap;
        }

        .levytate-wordmark {
          display: inline-flex;
          align-items: center;
          gap: 0.06em;
          width: max-content;
          max-width: 100%;
          font-family: "Cherry Bomb One", Arial, Helvetica, sans-serif;
          font-size: var(--levytate-logo-size, clamp(2.25rem, 4vw, 3.1rem));
          line-height: 0.78;
          letter-spacing: -0.05em;
          text-shadow: 2px 2px 0 #17325c;
          white-space: nowrap;
          transform: translateZ(0);
        }

        .levytate-wordmark span:first-child {
          color: #c7f0e4;
        }

        .levytate-wordmark span:last-child {
          color: #ff8e95;
        }
      `}</style>
      <div className={`levytate-wordmark ${className}`} aria-label="LevyTate" role="img">
        <span>Levy</span>
        <span>Tate</span>
      </div>
    </>
  );
}
