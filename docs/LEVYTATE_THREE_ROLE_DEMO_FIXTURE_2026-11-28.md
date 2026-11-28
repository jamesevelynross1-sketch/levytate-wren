# Three-role sales demonstration fixture

## Scope

This is an explicitly fictional, database-backed demonstration of the actual `/levytate/app` in isolated staging. It does not use the older Portakabin prototype. It creates no Supabase Auth users, sends no messages, records no legal acceptance and changes no schema.

Execute the reviewed seed only against Supabase project `njyxfjkzbprowhnuwcud`. The fixed workspace is `3fde3629-5fc0-4588-81f4-d2858cd9a24c`, **Northstar Manufacturing · Demo**, with template `levytate-sales-demo-v1`.

| Identity | Role | Example person |
| --- | --- | --- |
| `admin.demo@levytate.test` | Employer Admin | Alex Morgan |
| `manager.demo@levytate.test` | Line Manager | Sam Carter |
| `employee.demo@levytate.test` | Employee | Taylor Reed |

These fictional addresses do not receive email. Access requires the separately configured staging internal demonstration gate and access code. No access code or signing credential belongs in source control.

## Prepared story

- Taylor has one complete draft for the Data analyst standard, mapped to the actual employee role. The support answer includes an illustrative March 2027 start, subject to real provider and eligibility checks.
- Sam manages Taylor, Jamie Ellis and Riley Bennett. Jamie has an application already waiting for a manager decision, so the queue is populated before Taylor submits.
- Riley is a separate fictional enrolled learner, with a recent progress update and recorded manager check-in. This lets the manager show ongoing support without advancing Taylor into enrolment.
- The admin has organisation details, two sites, business priorities, people and one published demonstration programme. The setup wizard can be revisited; it reflects the saved records.
- Finance contains twelve hand-authored sample transactions for June to November 2026. They represent £72,000 receipts, £54,000 apprenticeship spend and a final sample balance of £138,000, from an assumed £120,000 opening balance. These are labelled fictional and are independent of James's 132 imported transactions.

The provider **Northstar Learning Partner (fictional demo)** and its programme are simulated catalogue assets, not a real provider endorsement or verified commercial offer. Their labels and notes say this explicitly. Catalogue publication requires the existing verified/reviewed fixture states. Only this demo organisation receives an active provider/programme selection. The real ST0118 reference is used without modifying its official metadata.

## Approval configuration

This demo uses the existing bounded configurable workflow:

1. Employee submission.
2. Line Manager review and approval.
3. Employer Admin final approval.
4. Provider handoff.

The published version is `3758afe2-6259-46bb-b96f-e21988db7e9e`. The organisation capability is enabled only for this new demo. The staging branch also needs `LEVYTATE_APPLICATION_WORKFLOWS_ENABLED=true` so the app renders the pinned workflow. Production and the default legacy Apprenticeship Lead approval route remain unchanged.

Taylor acquires this version through the real submit command. Jamie's prepared queue example is already pinned at the manager step. Riley's historic application predates the demonstration workflow and retains its historical final approval.

## Seed and inspection

`scripts/demo-sales-seed.sql` is one transaction with a fixed advisory lock, exact staging sentinel checks, collision checks and an official-reference precondition. It creates the new demo records and adds one clearly fictional provider/programme pair under the existing canonical catalogue organisation. It does not edit pre-existing employer records, existing catalogue assets, Auth or Storage.

The seed is not a reset. A repeat invocation checks the marker and three canonical identities and returns without replacing presentation progress. If identifiers collide with other records, it aborts.

Run `scripts/demo-sales-inspect.sql` before and after application. Confirm the three roles, reporting line, one available published programme, the configured workflow, three applications, one enrolled learner and twelve fictional finance transactions. The original finance count should remain 132.

## Repeating a presentation

Changes persist across role switches and refreshes. Use Taylor's application for the connected submission and approval story. Stop after the admin final decision if a simple restart is required; Riley is available to show learner progress separately.

The initial delivery has an operator reset, not a presenter reset button:

1. Read Taylor's current revision using the inspection query.
2. Generate a fixed-scope reset with `node scripts/demo-sales-reset.mjs --expected-revision <verified integer>`.
3. Review the emitted SQL and execute it only against staging project `njyxfjkzbprowhnuwcud`.
4. Re-run inspection and refresh every open demo tab before the next presentation.

The generator makes no network or database calls. Its SQL rechecks the exact fictional workspace, three user identities, Taylor and Sam's People records and reporting line, the expected application revision and the published four-step workflow. It refuses any downstream Taylor learner/enrolment, extra application, changed contacts, unexpected workflow, or an oversized workflow history. It preserves application answers, the existing workflow instance, every workflow event, application history, command receipts and all audit records. It also records a snapshot and the previous/next revision and workflow lock version in a new operator audit. Jamie and Riley are untouched.

The resulting state depends on whether Taylor has already submitted:

| Starting condition | State after operator restart | Employee action |
| --- | --- | --- |
| No pinned workflow instance | Draft, owned by Employee | Submit application |
| Existing pinned workflow, including final approval | More information requested, owned by Employee; the existing instance is `needs_information` with both `current_step_id` and `return_step_id` set to `line-manager-review` | Respond and resubmit |

The second route is an explicitly reopened repeat presentation. It does not erase the earlier presentation or pretend Taylor has never applied. The saved note identifies the demo operator's restart, and earlier decisions remain historical. The real employee resubmission returns the application to the Line Manager, after which the actual manager and Employer Admin decisions are required again. Application revision and workflow lock version only increase, so stale tabs must refresh. The original submission timestamp remains intact.

### Why a repeat uses resubmission

The current `levytate_apply_application_command` implementation in `supabase/release-migrations/20261109181634_manager_personal_application_permissions.sql` initializes the first submission step only when `submit` creates a new workflow instance. Replacing the application status with Draft while retaining an existing instance would fail with a workflow conflict. Removing that instance is also inappropriate: its events are append-only and reference the original pinned instance.

The existing command already supports the preserved-state route. `save_and_submit` maps More information requested to `resubmit`; it requires the employee's own application, the current application revision and expected workflow lock version. For a `needs_information` instance with a return step, it restores that step as active, clears the return step, increments the workflow lock, appends an employee resubmission event, and derives Awaiting Manager Review / Line Manager from the configured step. `EmployeeExperienceModule` supplies that command through its **Respond and resubmit** button, and `levytate-workspace` supplies the current lock version. The restart therefore needs no engine change, trigger bypass or deletion of evidence. The operator audit records the deliberate lock-version advance during reopening; it does not fabricate an approval or manager information-request event.

If Taylor has entered pre-enrolment or the dataset has been changed, the reset deliberately stops. Inspect that state and prepare a separate explicit fixture repair; do not use broad tenant resets or the historic operational RBAC seed.

## Acceptance still required

Preparing this fixture does not prove working live authentication or UX. Verify all three actual sign-ins, role restrictions, employee submission, the same application in Sam's queue, admin final approval, refresh persistence, desktop/mobile layouts and the original employer data boundaries. Record the tested deployment commit and resulting state.
