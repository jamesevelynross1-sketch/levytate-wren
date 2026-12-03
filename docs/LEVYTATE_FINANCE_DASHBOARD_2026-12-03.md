# Finance and DAS dashboard: compact decision workspace

## Purpose

Use the available screen width so an employer can understand the levy position,
compare the forecast and plan new starts in the same view. The supplied competitor
reference informed information density only. The interface uses LevyTate's own
type, colours, components and existing financial model.

## Presentation

- Finance uses the full content width beside the existing application navigation.
  Its page title and neighbouring view links share a compact header.
- A single summary strip contains the latest evidenced DAS balance, projected
  closing balance, modelled future expiry, employer contribution, estimated
  existing payments and transfers, and proposed programme value.
- Existing commitments means the sum of modelled existing payments and outgoing
  transfers within the selected horizon. It is not an invoice reconciliation or
  a lifetime contractual liability.
- The evidence strip identifies reported or manual evidence, its date, historical
  data, illustrative fixtures, unclassified rows and outstanding assumptions.
  Details expand in place. No payment-matching or DAS-reconciliation claim is made.
- The forecast uses most of the desktop width, alongside monthly assumptions and
  cohort planning. An active cohort editor appears first in that planning column.
- Chart text stays readable as its container resizes. The month selector provides
  keyboard access to the values, and the monthly table and exports remain available.
- On narrow screens, metrics form two columns and the chart and planner stack.
  Funding history, detailed assumptions, saved session plans and calculation
  guidance remain in the same workspace.

## Behaviour preserved and small usability fixes

The existing forecast engine, eligibility checks, data permissions, server import
path, mutation receipts and evidence reconciliation functions are unchanged.
Draft cohort changes remain previews until explicitly added to the plan. Saved
scenarios remain session-only, with download and reload for later use.

Programme search now matches all search words independently, so punctuation in
titles does not prevent a query such as "AI and automation" from finding a match.
Accepting a cohort returns focus to its financial outlook. Unknown opening-fund
ages also produce "Unknown" for expiry avoided in the unsaved cohort preview,
consistent with the dashboard and comparison chart.

## Validation

- The nine existing finance, evidence, command, response and design regression
  suites passed: 72 tests, including imported histories without balance columns
  and genuinely empty workspaces.
- Full application lint and TypeScript checking passed locally.
- A local production build completed successfully before final presentation
  refinements. The exact committed revision is additionally built by the existing
  GitHub launch gate and Vercel staging integration.
- The actual finance components were exercised in an isolated browser harness with
  the existing illustrative fixture and catalogue. Desktop and mobile layouts,
  a 1280px laptop layout, programme search, ten-learner live forecast changes,
  explicit cohort acceptance, unknown expiry and mobile horizon changes were
  inspected. The 390px mobile component had no horizontal overflow.
- The harness substituted only workspace/catalogue context and used a representative
  shell. It does not establish authenticated end-to-end acceptance, and no real
  employer records were changed during visual testing.

## Release scope

Existing `codex/levytate-free-staging-20261124` branch and `levytate-wren` preview
project only. No database migration, production promotion, domain change or
authentication change is part of this work.
