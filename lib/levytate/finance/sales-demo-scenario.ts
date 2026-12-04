/**
 * Curated, fictional sales demonstrations. The existing imported DAS ledger is
 * never modified by these templates. Remaining-fund ages, outstanding
 * commitments, future receipts, transfers and starts are invented assumptions.
 * They are NOT a DAS reconciliation or funding approval.
 *
 * Usable only for three explicitly named fictional organisations, their exact
 * recognised training CSV, and a matching historical balance. A server-only
 * Preview/branch gate is required before any template is exposed in the UI.
 */
import type { LevyFinanceState, LevyFinanceSummary } from "./types";
import {
  forecastLevy,
  validatePlanner,
  type PlannedCohort,
  type PlannerInputs,
} from "./levy-planner";

export type FinanceDemoKind = "full-mock" | "northstar";
export type FinanceDemoPreset = "expiry" | "investment" | "stretch";

type SalesTemplate = {
  organisationIds: readonly string[];
  fileName: string;
  rows: number;
  balanceDate: string;
  balancePence: number;
  openingMonth: string;
  openingFunds: PlannerInputs["openingFunds"];
  receiptsPence: number;
  existingPence: number;
  existingMonths: number;
  existingCashRate: 0 | 5 | 25;
  transferPence: number;
  transferMonths: number;
};

const fullMock: SalesTemplate = {
  organisationIds: [
    "ebd1d5a9-c394-4a0f-8c7f-cdac714e6cbf",
    "942d5139-62ec-4265-9ce9-6f2263e1d6af",
  ],
  fileName: "mock_DAS_v1_transactions.csv",
  rows: 132,
  balanceDate: "2026-08-26",
  balancePence: 70_972_600, // £709,726, as already recorded in the mock ledger
  openingMonth: "2026-08",
  // Speculative distribution ONLY; these receipt ages are not in the CSV.
  openingFunds: [
    { receiptMonth: "2025-11", amountPence: 14_000_000 },
    { receiptMonth: "2026-01", amountPence: 12_972_600 },
    { receiptMonth: "2026-03", amountPence: 15_000_000 },
    { receiptMonth: "2026-05", amountPence: 16_500_000 },
    { receiptMonth: "2026-08", amountPence: 12_500_000 },
  ],
  receiptsPence: 9_571_700, // £95,717, the actual mock August receipt
  existingPence: 6_500_000, // £65,000/month, hypothetical residual commitments
  existingMonths: 24,
  existingCashRate: 5, // illustrative legacy-contract shortfall
  transferPence: 1_200_000, // £12,000/month, hypothetical outgoing transfers
  transferMonths: 10,
};

const northstar: SalesTemplate = {
  organisationIds: ["3fde3629-5fc0-4588-81f4-d2858cd9a24c"],
  fileName: "fictional-demo-das-jun-nov-2026.csv",
  rows: 12,
  balanceDate: "2026-11-26",
  balancePence: 13_800_000, // £138,000 mock statement balance
  openingMonth: "2026-11",
  openingFunds: [
    { receiptMonth: "2026-08", amountPence: 5_000_000 },
    { receiptMonth: "2026-09", amountPence: 4_800_000 },
    { receiptMonth: "2026-10", amountPence: 4_000_000 },
  ],
  receiptsPence: 1_200_000, // £12,000/month hypothetical ongoing receipts
  existingPence: 850_000, // £8,500/month hypothetical existing commitments
  existingMonths: 24,
  existingCashRate: 5,
  transferPence: 120_000,
  transferMonths: 8,
};

const template: Record<FinanceDemoKind, SalesTemplate> = {
  "full-mock": fullMock,
  northstar,
};

const title: Record<FinanceDemoPreset, string> = {
  expiry: "Funding at risk",
  investment: "Targeted investment",
  stretch: "Growth stress test",
};

const narrative: Record<FinanceDemoPreset, string> = {
  expiry: "Current commitments and outgoing transfers, without new starts. Shows potential levy expiry.",
  investment: "Add two planned apprenticeship cohorts to show how investment can reduce at-risk funds.",
  stretch: "Test a deliberately ambitious expansion. See funding pressure, levy shortfalls and employer cash.",
};

function cohort(
  id: string,
  name: string,
  standardId: string,
  standardTitle: string,
  level: number,
  startMonth: string,
  learners: number,
  pricePerLearnerPence: number,
  durationMonths: number,
  ageAtStart: number,
  department: string,
): PlannedCohort {
  return {
    id, name, standardId, standardTitle, level, startMonth, learners,
    pricePence: pricePerLearnerPence,
    bandPence: pricePerLearnerPence,
    durationMonths,
    assessmentMonths: 3,
    ageAtStart,
    exception: "none",
    route: "levy",
    fundingChecked: false, // no fictional funding eligibility approval
    department,
  };
}

const fullCohorts: PlannedCohort[] = [
  cohort("demo-ai-core", "AI capability · operations", "ST1512",
    "AI and automation practitioner", 4, "2027-01", 24, 1_800_000, 18, 29, "Operations"),
  cohort("demo-data", "Data analysts · finance & insights", "ST0118",
    "Data analyst", 4, "2027-02", 30, 1_500_000, 24, 28, "Finance"),
  cohort("demo-admin", "Early-career business administration", "ST0070",
    "Business administrator", 3, "2027-03", 20, 500_000, 18, 21, "Business support"),
  cohort("demo-ai-growth", "AI scale-up stress case", "ST1512",
    "AI and automation practitioner", 4, "2027-04", 80, 1_800_000, 18, 29, "Cross-functional"),
];

const northstarCohorts: PlannedCohort[] = [
  cohort("demo-northstar-ai", "AI automation · delivery team", "ST1512",
    "AI and automation practitioner", 4, "2027-01", 8, 1_800_000, 18, 28, "Delivery"),
  cohort("demo-northstar-data", "Data analysts · operations", "ST0118",
    "Data analyst", 4, "2027-02", 6, 1_500_000, 24, 28, "Operations"),
  cohort("demo-northstar-admin", "Early-career team development", "ST0070",
    "Business administrator", 3, "2027-04", 8, 500_000, 18, 21, "Business support"),
];

/** The source filename alone is never sufficient to expose a sample. */
export function recogniseFinanceDemo(
  organisationId: string,
  state: LevyFinanceState,
  summary: LevyFinanceSummary,
): FinanceDemoKind | null {
  if (state.mode !== "persistent") return null;
  for (const kind of ["full-mock", "northstar"] as const) {
    const source = template[kind];
    if (!source.organisationIds.includes(organisationId)) continue;
    const importMatched = state.imports.some(record =>
      record.fileName === source.fileName &&
      record.sourceRows === source.rows &&
      record.dateRange?.to === source.balanceDate,
    );
    if (!importMatched || state.transactions.length !== source.rows) continue;
    if (summary.currentBalance.source !== "reported" ||
        summary.currentBalance.asOf !== source.balanceDate ||
        summary.currentBalance.amountPence !== source.balancePence) continue;
    return kind;
  }
  return null;
}

export function makeFinanceSalesDemo(
  kind: FinanceDemoKind,
  preset: FinanceDemoPreset,
): { name: string; description: string; input: PlannerInputs } {
  const source = template[kind];
  const candidates = (kind === "northstar" ? northstarCohorts : fullCohorts);
  const plan: PlannerInputs = {
    openingMonth: source.openingMonth,
    openingPence: source.balancePence,
    openingFunds: source.openingFunds.map(fund => ({ ...fund })),
    horizon: 36,
    monthlyReceiptsPence: source.receiptsPence,
    monthlyExistingPence: source.existingPence,
    existingMonths: source.existingMonths,
    existingShortfallRate: source.existingCashRate,
    monthlyTransferPence: source.transferPence,
    transferMonths: source.transferMonths,
    cohorts: (preset === "expiry" ? [] :
      preset === "investment" ? candidates.slice(0, 2) : candidates
    ).map(item => ({ ...item })),
  };
  const errors = validatePlanner(plan);
  if (errors.length) throw new Error("Demo scenario failed validation: " + errors.join(" "));
  return {
    name: title[preset],
    description: narrative[preset],
    input: plan,
  };
}

export function financeSalesDemoFacts(kind: FinanceDemoKind) {
  const source = template[kind];
  const baseline = forecastLevy(makeFinanceSalesDemo(kind, "expiry").input);
  const targeted = forecastLevy(makeFinanceSalesDemo(kind, "investment").input);
  const stretch = forecastLevy(makeFinanceSalesDemo(kind, "stretch").input);
  return {
    recordedBalancePence: source.balancePence,
    recordedAsOf: source.balanceDate,
    historicalFile: source.fileName,
    originalRows: source.rows,
    baselineExpiryPence: baseline.expiry,
    targetedExpiryPence: targeted.expiry,
    stretchCashPence: stretch.cash,
    coInvestmentStressMonth: stretch.firstShortfallMonth,
  };
}
