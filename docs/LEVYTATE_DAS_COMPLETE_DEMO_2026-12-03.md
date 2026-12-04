# LevyTate — complete fictional DAS presentation scenario (3 December 2026)

## Historical source: existing files, unchanged
- Full sample: LevyTate Fresh Workspace and LevyTate Test Ltd, each with 132 transactions from mock_DAS_v1_transactions.csv, including historical levy receipts, apprentice spend, expiry, transfers, adjustments and provider/learner references. Original mock reported balance: £709,726 dated 26 August 2026.
- Northstar Manufacturing Demo: 12 transactions from fictional-demo-das-jun-nov-2026.csv, reported balance £138,000 dated 26 November 2026. No historical expiry or transfers were in this smaller file; the new scenario uses *forecast assumptions*, not invented past transactions.
- This is historical and wholly fictional imported DAS evidence, never a current account feed. All original finance transactions/imports remain untouched.

## One-click interactive walkthrough
A protected Preview-only workspace shows:
1. Funding at risk — unchanged existing commitments, predicted receipts and fictional outgoing transfers, with no new starts; clearly labelled *modelled expiry*.
2. Targeted starts — two Level 4 cohorts (AI and automation practitioner and Data analyst), on indicative contract-price and start assumptions; the chart compares their levy balance and hypothetical avoided expiry against the baseline.
3. Scale-up stress test — deliberately ambitious volume, additional under-25 Level 3 Business administrator starts and enough new adult AI starts to demonstrate expected 25% employer co-investment after levy depletion; this is not a recommendation.

The full mock has four proposed cohorts in its stress case (24 AI, 30 data, 20 early-career administration, 80 additional AI) and the smaller Northstar demo has three (8 AI, 6 data, 8 early-career administration). These numbers are *storytelling assumptions*, not source-derived learner counts.

In all cases the fictitious opening receipt-age buckets sum EXACTLY to the pre-existing historical mock statement balance. Every such age, price, cohort, contract duration, transfer, future receipt, employer cash rate and existing monthly spend estimate is explicitly identified as an assumption. No verified funding checkbox is set. The underlying forecast still uses the levy route exclusively (not private training). The method and exports remain available.

## Technical and security boundaries
- A server-side condition enables examples only on the existing protected Vercel Preview staging branch, not production. A second client-side recogniser requires an exact allowlisted fictional organisation UUID, original import filename, row count and date range, and exact reported source balance. Other customers never see this sales demonstration.
- The sample automatically opens with the targeted investment preset on known demo tenants; switching scenarios only alters in-memory planner inputs. It does not write finance records, learners, permissions or enrolments. Clearing the demo returns to the actual historical evidence assumptions. Export/import of the plan remains supported.
- Importing new DAS evidence retains a previously edited plan for deliberate reconciliation; it does not silently replace new evidence with fictional ages.
- Future levy fund expiry is forecast by consuming known-age buckets in *earliest expiry date* order, not merely oldest receipt order, because after August 2026 a 12-month receipt can expire before an older 24-month one. Unknown-age buckets remain last.
- User must still check real unspent fund-age evidence, contractual future provider instalments, current DAS balance, standard availability, learner eligibility and employer transfer allowance before using any forecast to make a decision.
- Staging-only source and UI changes. No real customer data, production release, DNS or DB migration in this change.

## Validation
Tests in tests/finance-sales-demo.test.ts and tests/levy-planner.test.ts cover import/tenant/balance gating, fictional disclosure, aged-fund sums, 12-to-24 month transition spending order, baseline versus proposed expiry, employer cash, transfer commitments, cohort forecasts and account arithmetic. Existing CI and disposable local Core acceptance continue to protect employer roles, bank-like import consistency and provider boundaries.

Policy reference: https://www.gov.uk/government/publications/resources-for-promoting-apprenticeships-and-skills/growth-and-skills-levy-accessible-version-of-gsl-reforms-factsheet
