import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { calculateLevyFinance } from "@/lib/levytate/finance/calculations";
import { forecastLevy, validatePlanner } from "@/lib/levytate/finance/levy-planner";
import { financeSalesDemoFacts, makeFinanceSalesDemo, recogniseFinanceDemo } from "@/lib/levytate/finance/sales-demo-scenario";
import type { LevyFinanceState } from "@/lib/levytate/finance/types";
import { createEmptyMvpWorkspace } from "@/lib/levytate/mvp/workspace";

vi.mock("@/components/levytate-mvp/MvpWorkspaceStore",()=>({
  useMvpWorkspace:()=>({data:createEmptyMvpWorkspace()}),
}));
vi.mock("@/components/levytate-mvp/LevyTateStandardsProvider",()=>({
  useLevyTateStandards:()=>({selectableStandards:[],loading:false}),
}));
import { LevyFundingPlanner } from "@/components/levytate-mvp/LevyFundingPlanner";

const orgIds={
  full:"ebd1d5a9-c394-4a0f-8c7f-cdac714e6cbf",
  northstar:"3fde3629-5fc0-4588-81f4-d2858cd9a24c",
};
const ledger={
  "full-mock":{file:"mock_DAS_v1_transactions.csv",date:"2026-08-26",rows:132,balance:70_972_600},
  northstar:{file:"fictional-demo-das-jun-nov-2026.csv",date:"2026-11-26",rows:12,balance:13_800_000},
} as const;

function sourceFor(kind:"full-mock"|"northstar"):LevyFinanceState {
  const fixture=ledger[kind];
  return {
    version:1,mode:"persistent",
    imports:[{
      id:"mock-"+kind,fileName:fixture.file,sourceRows:fixture.rows,newTransactions:fixture.rows,
      duplicateRows:0,reviewRows:0,dateRange:{from:"2024-09-05",to:fixture.date},
      importedAt:"2026-11-27T12:00:00.000Z",
    }],
    transactions:Array.from({length:fixture.rows},(_,n)=>({
      transactionId:"demo-tx-"+n,transactionDate:fixture.date,description:"fictional imported transaction",
      category:"levy_in" as const,amountPence:1000,
      reportedBalancePence:n===fixture.rows-1?fixture.balance:undefined,
      sourceRow:n+2,fingerprint:"demo-fingerprint-"+n,
    })),
  };
}

describe("staging-only fictional DAS presentation scenarios",()=>{
  it("recognises only the exact fictional tenant, source and historical balance",()=>{
    for(const [kind,org] of [["full-mock",orgIds.full],["northstar",orgIds.northstar]] as const){
      const state=sourceFor(kind);
      const summary=calculateLevyFinance(state);
      expect(recogniseFinanceDemo(org,state,summary)).toBe(kind);
      expect(recogniseFinanceDemo("another-employer",state,summary)).toBeNull();
      expect(recogniseFinanceDemo(org,{...state,mode:"fixture"},summary)).toBeNull();
      expect(recogniseFinanceDemo(org,{...state,imports:[]},summary)).toBeNull();
      expect(recogniseFinanceDemo(org,{...state,transactions:state.transactions.slice(1)},summary)).toBeNull();
      const altered={...state,transactions:[...state.transactions.slice(0,-1),{...state.transactions.at(-1)!,reportedBalancePence:1}]};
      expect(recogniseFinanceDemo(org,altered,calculateLevyFinance(altered))).toBeNull();
    }
  });

  it("allocates hypothetical ages exactly and never claims approval",()=>{
    for(const kind of ["full-mock","northstar"] as const){
      for(const preset of ["expiry","investment","stretch"] as const){
        const {input}=makeFinanceSalesDemo(kind,preset);
        expect(validatePlanner(input)).toEqual([]);
        expect(input.openingPence).toBe(ledger[kind].balance);
        expect(input.openingFunds.reduce((sum,b)=>sum+b.amountPence,0)).toBe(input.openingPence);
        expect(input.openingMonth).toBe(ledger[kind].date.slice(0,7));
        expect(input.horizon).toBe(36);
        expect(input.cohorts.every(c=>c.route==="levy" && !c.fundingChecked)).toBe(true);
        expect(input.monthlyExistingPence).toBeGreaterThan(0);
        expect(input.monthlyTransferPence).toBeGreaterThan(0);
        expect(input.cohorts.every(c=>c.startMonth>input.openingMonth)).toBe(true);
        expect(forecastLevy(input).openingUnaged).toBe(0);
      }
    }
  });

  it("demonstrates expiry reduction, cohort spending and co-investment",()=>{
    for(const kind of ["full-mock","northstar"] as const){
      const noNew=forecastLevy(makeFinanceSalesDemo(kind,"expiry").input);
      const focused=forecastLevy(makeFinanceSalesDemo(kind,"investment").input);
      const growth=forecastLevy(makeFinanceSalesDemo(kind,"stretch").input);
      expect(noNew.expiry).toBeGreaterThan(0);
      expect(focused.expiry).toBeLessThan(noNew.expiry);
      expect(growth.cash).toBeGreaterThan(0);
      expect(focused.proposedDue).toBeGreaterThan(0);
      expect(growth.proposedDue).toBeGreaterThan(focused.proposedDue);
      expect(growth.rows.some(row=>row.transfersDue>0)).toBe(true);
      expect(growth.rows.some(row=>row.existingDue>0)).toBe(true);
      expect(growth.rows.some(row=>row.proposedCash>0)).toBe(true);
      expect(growth.rows.every(row=>row.closing===row.opening+row.receipts-row.levyUsed-row.expired)).toBe(true);
      const facts=financeSalesDemoFacts(kind);
      expect(facts.recordedAsOf).toBe(ledger[kind].date);
      expect(facts.baselineExpiryPence).toBe(noNew.expiry);
      expect(facts.targetedExpiryPence).toBe(focused.expiry);
      expect(facts.stretchCashPence).toBe(growth.cash);
    }
  });

  it("labels the source and future assumptions fictional in the rendered Finance UI",()=>{
    const state=sourceFor("full-mock");
    const markup=renderToStaticMarkup(createElement(LevyFundingPlanner,{
      summary:calculateLevyFinance(state),salesDemoKey:"full-mock",
      actuals:createElement("span",null,"Original imported DAS history"),
    }));
    expect(markup).toContain("finance-demo-walkthrough");
    expect(markup).toContain("Fictional prospect demonstration");
    expect(markup).toContain("Funding at risk");
    expect(markup).toContain("Targeted starts");
    expect(markup).toContain("Scale-up stress test");
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain("Illustrative scenario");
    expect(markup).toContain("Mock DAS");
    expect(markup).toContain("Fictional DAS history");
    expect(markup).toContain("No provider or learner eligibility has been verified.");
    expect(markup).toContain("Original imported DAS history");
    expect(markup).toContain("Planned investment");
    expect(markup).toContain("Existing commitments only");
    expect(markup).toContain("With proposed starts");
  });
});
