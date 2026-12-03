# LevyTate visual alignment review — 3 December 2026

## Purpose

The reported finance defect placed neighbouring currency inputs at different heights when one label wrapped. The same layout pattern appeared in shared form fields and several local form helpers. This pass addresses that common cause and reviews spacing across the employer, learner, manager, provider and demonstration surfaces.

The work aims for consistent, readable alignment at narrow and wide viewport sizes. It does not rely on truncating labels, hiding overflow, or giving every label a fixed height.

## Changes

### Shared forms and actions

`FormGrid` and the shared field components now expose explicit label, control and help tracks. CSS subgrid lets adjacent fields share those tracks when their labels or guidance have different lengths. Native controls retain their associated labels. Searchable selects have a full-width outer field with an internal search-and-selection layout; tag inputs wrap long tokens while preserving the standard minimum control height. Checkbox fields and inline actions use the same layout vocabulary.

Equivalent field helpers were updated in learner records, employee experiences, setup, requests, assessments, learning time, support, Lift, manager check-ins, access administration, provider workspaces and login forms. Form and panel actions wrap when space is constrained.

### Finance and dashboard metrics

The finance quick-input pair shares label and control tracks, and becomes a single column when the available container is too narrow. The last-reported reference line can wrap without colliding with neighbouring figures. Finance metric cards share label, value and explanatory-copy tracks, and chart readouts adapt their columns to available width. Assumptions and planned-cohort editors use the shared form structure.

Provider and shared metric groups use the same alignment approach. Long labels remain readable, while number baselines and supporting text align across a row.

### Shells and content spacing

The employer and provider shells use consistent page gutters and flexible content widths. Card and panel actions have explicit minimum-width and wrapping behavior. Provider overview, delivery, programme, handoff and resource surfaces adopt the shared spacing hooks. Demonstration pages load the shared design scope, and their shell only reserves a side rail when one is present.

The employer setup return panel renders once in the shell; its navigation regression test now explicitly verifies there is exactly one instance.

At widths below 360 pixels, the employer header uses a smaller wordmark to preserve space between navigation, brand, notifications and the account control. Demo and prospect controls occupy a separate wrapping context strip. The primary sticky header keeps its 72-pixel height, so side navigation offsets remain stable.

### Persistent account data at narrow widths

The authenticated local browser check exposed an additional People-page overflow after the separately fetched account list finished loading. The employee modal remained aligned; long account email addresses expanded implicit grid columns in the page beneath it. The defect was reproduced with the actual account-access component and fictional UUID-shaped email addresses. Explicit bounded grid tracks now keep account cards within the panel, and the shared design system respects the existing `break-all` utility used for email and identity fields.

The CI-shaped People fixture changed from a 339-pixel document inside a 305-pixel available viewport to matching 305-pixel widths. Both the six-field collapsed editor and the ten-field expanded editor then passed bounds and alignment checks at 320, 390, 768 and 1280 CSS-pixel frame widths. This also exercises the incomplete employer-setup state and populated account list, which the earlier fallback fixture did not contain.

### Regression checks

`scripts/release-premium-visual-browser.mjs` adds geometry checks for employee-editor fields, finance quick inputs, finance metrics and planned-cohort fields. The field check selects the outer control wrapper before nested native controls, so composite searchable/tag controls are measured correctly. It compares controls within the same visual row rather than assuming all form labels occupy one line. Closed disclosure descendants are excluded from visible geometry measurements; the People editor is then explicitly expanded and checked again at each width. Numeric diagnostics and a failure screenshot distinguish field alignment issues from document overflow without logging field values.

People checks wait for the account-access form to finish loading before measuring. The primary header also receives explicit rectangle-overlap and containment checks: a page can fit the viewport while its logo and buttons still overlap, so document width alone is insufficient.

The provider browser acceptance harness has also been aligned with the established interface: authenticate to Overview, follow Record progress to Learners, then use the Programme note option. The former direct-delivery redirect and old heading expectations predated this visual pass. The revised harness retains the existing authentication, tenant isolation, submission, employer review and revocation assertions.

The provider form check activates the visible type labels and verifies the associated radio state. Each field, submission and review step has a separate safe diagnostic stage. This follows a timeout during programme-report preparation; the precise original failing interaction was not available in that run's coarse diagnostic. Both visible choices and their resulting fields were verified in the component browser preview, including the same viewport-resize sequence used by CI.

## Verification

### Automated checks on the current working tree

| Check | Result |
|---|---|
| `npm run test`, pinned Node 22 / npm 11.6.2 | Passed: 153 test files passed, 1 skipped; 2,111 tests passed, 2 skipped |
| `npm run lint`, pinned Node 22 / npm 11.6.2 | Passed with no ESLint findings |
| `git diff --check` | Passed |
| Production build | Passed: exit 0; 115 pages generated |
| `npm run typecheck`, pinned Node 22 / npm 11.6.2 | Passed: exit 0, after the completed production build |
| Authenticated local visual geometry | Included in the disposable local Core acceptance workflow; uses genuine local Auth sessions and fictional data. Final workflow results are attached to the released commit in GitHub Actions. |

The existing skipped tests remain skipped; they are not counted as passed. Toolchain output included environment proxy warnings, with no test or lint failures.

Authenticated local evidence on UI commit `7c45f5a82f557ef2a01c6d094be8f042d39b2bcd` confirmed all 14 screen targets with zero failed or blocked visual checks, including the six-field and ten-field People editors and primary header at 320/390/768/1280 pixels. The employer, employee and manager browser stage reported 287 passing assertions, zero failures and one deliberately unproven external-inbox-delivery boundary in the local email environment. Provider delivery layout also passed at 390/640/768/1280/1440 pixels. The later provider submission test timeout prompted the interaction/diagnostic refinement described above; final whole-workflow results remain attached to the released commit.

The build surfaced an unused `ArrowRight` import after removal of the duplicate setup banner. The import was removed and a focused lint check was run by the coordinating implementation review.

### Browser checks using actual components and fictional local data

The following results were observed in the browser by the coordinating implementation review. Widths are CSS pixels within a responsive iframe, so the components execute their actual viewport and container-query behavior.

| Surface and state | Widths checked | Observed result |
|---|---|---|
| Finance default dashboard | 320, 390, 640, 768, 1024, 1280, 1440, 1920 | No document overflow; quick-field and metric alignment passed |
| Finance assumptions and planned-cohort editors | 320, 390, 768, 1280, 1440 | No document overflow; field geometry passed |
| Shared form gallery, including wrapped labels and composite controls | 320, 640, 768, 1280 | Outer-control alignment and overflow checks passed |
| Provider overview | 320, 390, 768, 1280 | Visual review and overflow checks passed |
| Provider programme editor, 17 fields | 320, 390, 640, 768, 1280, 1440 | Field alignment and overflow checks passed |
| Provider resource editor | 320, 640, 768, 1024, 1440 | Field alignment and overflow checks passed |
| Provider handoffs | 320, 768, 1440 | Visual review and overflow checks passed |
| Provider delivery | 320, 390, 768, 1280 | Visual review and overflow checks passed |
| Employee add modal, including expanded editor at 1280 | 320, 390, 768, 1280 | Outer-field alignment and overflow checks passed |
| People with persistent-account UI, long fictional email addresses and incomplete setup; collapsed and expanded employee editor | 320, 390, 768, 1280 | No document overflow; all 6 basic and 10 expanded controls bounded and aligned |
| Primary header and context strip: ordinary, active demo, prospect, combined, expired demo and combined expired states | 320, 390, 640, 768, 1024, 1280 | All 36 combinations passed document fit, control containment and overlap checks; primary row remained 72 pixels high |
| Prospect welcome dialog | 320 | Dialog panel remained within viewport; visual review completed |
| Main workspace Applications, Learners, Marketplace, Settings, Insights Overview, Copilot and Guidance Centre | 320, 768, 1440 | Layout and overflow checks passed; Insights exercised the unavailable-source state |
| Employee My Application and My Apprenticeship | 320, 768, 1440 | Layout and overflow checks passed |
| Manager Home, My Team and Approvals | 320, 768, 1440 | Layout and overflow checks passed |
| Employer setup Organisation step, 6 fields | 320, 768, 1440 | Outer-field alignment and overflow checks passed |
| Employee Learning Time activity editor, 12 fields | 320, 390, 768, 1280 | Outer-field alignment and overflow checks passed |
| Employee Support request, 4 fields | 320, 390, 768, 1280 | Outer-field alignment and overflow checks passed |
| Lift opportunity and expanded decision-capacity editor, 11 fields | 320, 768, 1440 | Outer-field alignment and overflow checks passed |
| Employer and provider sign-in | 320, 390, 768, 1440 | Layout and overflow checks passed |

The finance dashboard was checked again at 320, 768, 1280, 1440 and 1920 pixels after the final layout changes. At 1920 pixels, the label, value and supporting-copy top positions matched across all six metric cards. Earlier gallery readings that compared an inner nested input with a composite outer control were discarded, and the corrected outer-control measurement was used for the recorded results.

The setup manager-step employee list also received a visual layout review; no separate viewport matrix is claimed for that additional inspection.

## Scope and evidence limits

The scratch preview bundles the actual repository components, CSS and Tailwind utilities. It supplies fictional organisations, people, programmes and finance history through local fixtures. Unsupported requests show an unavailable state, and API mutations are rejected locally. Authentication is not bypassed, and no live services or outbound messages are used.

The responsive preview uses a scratch-only navigation adapter because an `about:srcdoc` frame cannot expose the ordinary application query string or update HTTP history. Consequently these checks provide visual and component-level evidence; they do not validate production authentication, router history, persistence, imports, uploads, API authorisation or complete end-to-end workflows. Direct fixture pages and authenticated deployment checks have different scopes and should be recorded separately.

Code review covered the shared design system, shells and current form helpers throughout the platform. Browser verification is limited to the surfaces, states and widths listed above; it is not a claim that every possible tenant value or workflow state has been rendered. Server-only modules and unavailable fixture data require their ordinary integration checks before broader claims can be made.

The current MVP persona set is Platform Admin, Employer Admin, Apprenticeship Lead, Line Manager and Employee. Older demonstration material includes Department Head; that does not establish an authenticated Department Head role in the current MVP.

## Release destination

The reviewed change is targeted at the existing `codex/levytate-free-staging-20261124` branch of `jamesevelynross1-sketch/levytate-wren`.

Staging review URL: https://levytate-wren-git-code-bf86bc-jamesevelynross1-sketchs-projects.vercel.app/levytate/app?module=Finance

Deployment readiness and the exact Git commit are verified after this record is committed and are reported in the release handoff. This record does not assert that an uncreated deployment is already ready. No production promotion is part of this change.
