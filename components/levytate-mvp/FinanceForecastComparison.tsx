"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compareForecastScenarios, type ForecastChartView, type ForecastScenario } from "@/lib/levytate/finance/forecast-comparison";
import { formatGbp, monthLabel } from "@/lib/levytate/finance/calculations";

type Props = {
  baseline: ForecastScenario;
  planned: ForecastScenario;
  horizon: 12 | 24 | 36 | 48;
  unknownOpeningPence: number;
  excludedCohorts?: number;
  description?: string;
  horizonControl?: ReactNode;
};
const gbp = (p: number) => formatGbp(p);

export function FinanceForecastComparison({ baseline, planned, horizon, unknownOpeningPence, excludedCohorts = 0, description, horizonControl }: Props) {
  const comparison = useMemo(() => compareForecastScenarios(baseline, planned), [baseline, planned]);
  const [selectedView, setSelectedView] = useState<"auto" | ForecastChartView>("auto");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const activeView: ForecastChartView = selectedView === "auto" ? comparison.preferredView : selectedView;
  const month = comparison.rows.find(row => row.month === selectedMonth) ?? comparison.rows.at(-1);
  const unaged = unknownOpeningPence > 0;
  const difference = comparison.extraCashPence;

  return <div data-testid="finance-scenario-comparison" className="lt-finance-chart min-w-0">
    <div className="lt-finance-chart-toolbar flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-lt-ink">Compare the financial impact</h3>
        <p className="mt-1 text-xs leading-5 text-lt-muted">{horizon}-month forecast · <span role="status">{description??"Balance and employer cash are separate measures."}</span></p>
      </div>
      {horizonControl}
    </div>

    <div className="lt-finance-chart-options mt-3 flex flex-wrap items-center justify-between gap-3">
      <div aria-label="Forecast chart legend" className="lt-finance-chart-legend flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-lt-muted">
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block w-5 border-t-2 border-dashed border-lt-ink" /> Existing commitments only</span>
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="inline-block w-5 border-t-2 border-lt-accent" /> With proposed starts</span>
        <span className={activeView === "cash" ? "w-full text-[11px] font-medium" : "sr-only"}>{activeView === "cash" ? "Cumulative employer cash, £" : "Levy balance, £"}</span>
      </div>
      <div role="group" aria-label="Forecast chart view" className="inline-flex shrink-0 rounded-lg border border-lt-border bg-[#f4f7f5] p-1">
        {([["levy", "Levy balance"], ["cash", "Employer cash"]] as const).map(([view, label]) =>
          <button type="button" key={view} aria-pressed={activeView === view} onClick={() => setSelectedView(view)}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lt-accent ${activeView === view ? "bg-[#102c3d] text-white shadow-sm" : "text-lt-muted hover:bg-white"}`}>{label}</button>
        )}
      </div>
    </div>

    <ComparisonGraph
      baseline={activeView === "cash" ? comparison.cashBaseline : comparison.levyBaseline}
      planned={activeView === "cash" ? comparison.cashPlanned : comparison.levyPlanned}
      months={comparison.rows.map(row => row.month)}
      selectedMonth={month?.month}
      onSelectMonth={setSelectedMonth}
      view={activeView}
    />

    {month ? <div className="lt-finance-chart-readout grid grid-cols-3 gap-x-4 gap-y-3 rounded-xl border border-lt-border bg-[#f7faf9] px-4 py-3 sm:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]">
      <label className="col-span-3 flex items-center justify-between gap-3 sm:col-span-1 sm:block">
        <span className="block text-xs font-medium text-lt-muted">Explore a month</span>
        <select aria-label="Explore forecast month" className="max-w-full rounded-md border border-[#102c3d]/15 bg-white px-2 py-1.5 text-xs font-semibold text-lt-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lt-accent sm:mt-1" value={month.month} onChange={event => setSelectedMonth(event.target.value)}>
          {comparison.rows.map(row => <option key={row.month} value={row.month}>{monthLabel(row.month)}</option>)}
        </select>
      </label>
      <div className="min-w-0 self-center">
        <p className="text-xs leading-4 text-lt-muted">{activeView === "cash" ? "Existing cash" : "Balance · existing"}</p>
        <strong className="mt-1 block break-words text-sm font-semibold tabular-nums text-lt-ink">{gbp(activeView === "cash" ? month.cashBaselinePence : month.levyBaselinePence)}</strong>
      </div>
      <div className="min-w-0 self-center">
        <p className="text-xs leading-4 text-lt-muted">With proposed starts</p>
        <strong className="mt-1 block break-words text-sm font-semibold tabular-nums text-lt-accent">{gbp(activeView === "cash" ? month.cashPlannedPence : month.levyPlannedPence)}</strong>
      </div>
      <div className="min-w-0 self-center">
        <p className="text-xs leading-4 text-lt-muted">{activeView === "cash" ? "Extra employer cash" : "Levy reduction"}</p>
        <strong className="mt-1 block break-words text-sm font-semibold tabular-nums text-lt-ink">{gbp(activeView === "cash" ? month.cashDifferencePence : month.levyDifferencePence)}</strong>
      </div>
    </div> : null}

    {excludedCohorts > 0 ? <p data-testid="finance-excluded-cohorts" role="status" className="lt-finance-chart-note mt-3 rounded-lg border border-[#e6b74a]/30 bg-[#fffaf0] px-3 py-2.5 text-xs leading-5 text-lt-secondary">
      {excludedCohorts} planned {excludedCohorts === 1 ? "cohort is" : "cohorts are"} awaiting valid apprenticeship funding evidence and are excluded from both charts. A missing funding band or test-only standard cannot be treated as privately funded spending.
    </p> : null}
    {comparison.levyLinesMatch && !comparison.cashLinesMatch ?
      <p role="status" data-testid="matched-levy-explanation" className="lt-finance-chart-note mt-3 rounded-lg bg-[#f4f8f6] px-3 py-2.5 text-xs leading-5 text-lt-secondary">
        Both levy-balance curves match because the proposed starts do not reduce DAS funding within this horizon. The estimated additional employer contribution of <strong className="text-lt-ink">{gbp(difference)}</strong> over {horizon} months is from co-investment when levy funds run short, or agreed costs above the funding band.
        {activeView === "cash" ? " The graph shows that contribution." : " Select Employer cash to see it."}
      </p> : null}
    {activeView === "levy" && unaged ?
      <p className="lt-finance-chart-note mt-3 text-xs leading-5 text-lt-muted">This balance projection is indicative: {gbp(unknownOpeningPence)} of opening levy funds have no known expiry age.</p> : null}

    <div className="lt-finance-chart-totals mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-lt-border pt-3 text-xs leading-5 text-lt-muted">
      <span>Modelled expiry avoided <strong className="ml-1 font-semibold tabular-nums text-lt-ink">{unaged ? "Unknown" : gbp(baseline.expiry - planned.expiry)}</strong></span>
      <span>Next 3 months expiry <strong className="ml-1 font-semibold tabular-nums text-lt-ink">{unaged ? "Unknown" : gbp(planned.rows.slice(0, 3).reduce((sum, row) => sum + row.expired, 0))}</strong></span>
      {planned.unfundedTransfers > 0 ? <span className="font-semibold text-lt-risk">Unfunded transfers: {gbp(planned.unfundedTransfers)}</span> : null}
      {planned.futureProposedDue > 0 ? <span>Programme payments beyond the selected horizon: <strong className="font-semibold tabular-nums text-lt-ink">{gbp(planned.futureProposedDue)}</strong></span> : null}
    </div>
  </div>;
}

function ComparisonGraph({ baseline, planned, months, selectedMonth, onSelectMonth, view }: { baseline: number[]; planned: number[]; months: string[]; selectedMonth?: string; onSelectMonth: (month: string) => void; view: ForecastChartView }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const resize = () => setWidth(Math.max(240, Math.round(element.getBoundingClientRect().width)));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const compact = width < 520;
  const max = Math.max(1, ...baseline, ...planned);
  const left = compact ? 12 : 76, right = 12, height = compact ? 220 : 240, bottom = compact ? 12 : 30, top = 18;
  const plot = height - top - bottom;
  const formatAxis = (pence: number) => pence >= 10_000_000 ? new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", notation: "compact", maximumFractionDigits: 1 }).format(pence / 100) : gbp(Math.round(pence));
  const activeIndex = months.indexOf(selectedMonth ?? "");
  const x = (i: number) => left + i * (width - left - right) / Math.max(1, months.length - 1);
  const y = (pence: number) => height - bottom - pence / max * plot;
  const points = (values: number[]) => values.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const intervals = width < 720 ? 3 : 4;
  const tickIndices = new Set(Array.from({ length: intervals + 1 }, (_, index) => Math.round((months.length - 1) * index / intervals)));

  return <div ref={container} className="lt-finance-chart-plot my-3 min-w-0">
    <div data-testid="chart-mobile-scale" className={`${compact ? "flex" : "hidden"} items-center justify-between pb-1 text-xs font-medium tabular-nums text-lt-muted`}><span>£0</span><span>Chart scale: {formatAxis(max)}</span></div>
    <svg data-testid={"finance-forecast-chart-" + view} viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block w-full" role="img"
      aria-label={view === "cash" ? "Forecast cumulative employer cash for existing commitments compared with proposed starts. Explore individual months using the month selector below." : "Forecast levy balance for existing commitments compared with proposed starts. Explore individual months using the month selector below."}>
      {[0, .25, .5, .75, 1].map(fraction => <g key={fraction}>
        <line x1={left} x2={width - right} y1={y(max * fraction)} y2={y(max * fraction)} stroke="#102c3d" opacity=".08" strokeDasharray={fraction === 0 ? undefined : "3 4"} />
        {!compact ? <text x={left - 10} y={y(max * fraction) + 4} textAnchor="end" fontSize="12" fill="#526575">{formatAxis(max * fraction)}</text> : null}
      </g>)}
      {months.length > 0 ? <path d={`M${x(0)},${height - bottom} L${planned.map((value, index) => `${x(index)},${y(value)}`).join(" L")} L${x(months.length - 1)},${height - bottom} Z`} fill="#08766d" opacity=".065" /> : null}
      <polyline data-testid="forecast-planned-line" points={points(planned)} fill="none" stroke="#08766d" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <polyline data-testid="forecast-baseline-line" points={points(baseline)} fill="none" stroke="#102c3d" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
      {activeIndex >= 0 ? <g>
        <line x1={x(activeIndex)} x2={x(activeIndex)} y1={top} y2={height - bottom} stroke="#159b8f" strokeDasharray="3 3" opacity=".5" />
        <circle cx={x(activeIndex)} cy={y(baseline[activeIndex])} r="4" fill="white" stroke="#102c3d" strokeWidth="2" />
        <circle cx={x(activeIndex)} cy={y(planned[activeIndex])} r="4.5" fill="#08766d" stroke="white" strokeWidth="2" />
      </g> : null}
      {months.map((month, index) => {
        const half = (width - left - right) / Math.max(1, months.length - 1) / 2;
        return <rect key={month} x={Math.max(left, x(index) - half)} y={top} width={index === 0 || index === months.length - 1 ? half : half * 2} height={plot} fill="transparent" className="cursor-crosshair" onPointerEnter={() => onSelectMonth(month)} onClick={() => onSelectMonth(month)} />;
      })}
      {!compact ? months.map((month, index) => tickIndices.has(index) ?
        <text key={month} x={x(index)} y={height - 6} textAnchor={index === 0 ? "start" : index === months.length - 1 ? "end" : "middle"} fontSize="12" fill="#526575">{monthLabel(month)}</text> : null) : null}
    </svg>
    <div data-testid="chart-mobile-months" className={`${compact ? "flex" : "hidden"} items-center justify-between gap-2 pt-1 text-xs text-lt-muted`}>
      {months.length > 0 ? <><span>{monthLabel(months[0])}</span><span>{monthLabel(months[Math.floor((months.length - 1) / 2)])}</span><span>{monthLabel(months[months.length - 1])}</span></> : null}
    </div>
  </div>;
}
