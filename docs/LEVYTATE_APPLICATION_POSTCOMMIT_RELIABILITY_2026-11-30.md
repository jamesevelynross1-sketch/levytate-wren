# LevyTate demo: false "Update awaiting confirmation" after submission

## Observation (30 November 2026)
At 10:24:17 UTC the fictional sales-demo Employee's application was actually committed in the `levytate_apply_application_command` transaction and a durable command receipt was stored. The application advanced to `Awaiting Manager Review`, revision 1. The same browser then displayed "Update awaiting confirmation". The manager review Operations task had not been created.

## Cause
`applyWorkspaceMutationForSession` performs two different writes in one HTTP request:
1. Commit the authoritative application and its idempotency receipt in Postgres.
2. Separately derive an Operations `review_application` action via `synchroniseApplicationReviewOperationalActions`.

The staging three-role demo authenticates the fictional Employee using `internal_beta` and has `auth_subject = NULL` and `auth_binding_status = not_prepared`. The guarded `levytate_apply_operational_action` SQL explicitly requires an Auth-bound identity for an Employee to derive their own manager action. That guard correctly rejects this secondary write but the route used to treat its failure as failure of the already committed application.

## Fix
- Keep the SQL identity guard unchanged.
- Make application commit authoritative. For the exact staging sales-demo Employee with unbound `internal_beta` identity, do not attempt the prohibited Operations creation; the canonical application is available in the manager's Approvals view and the manager Actions route can derive the pending review under the Line Manager.
- Other authenticated actors still run the synchronous Operations projection. If it fails after the application has been committed, emit a safe server warning and return the committed application/readback, rather than falsely presenting the save as failed. A genuine application command failure still rejects, retaining the original retry safety.
- Leave application idempotency keys, revisions, workflow ownership and all user input unchanged. No SQL, schema, Auth, production, or demonstration records are modified by this code change.
- Introduce unit tests that prove the difference between a durable commit failure and a noncritical derived-task failure, plus the narrowly scoped demo exception.

## Acceptance
- Exact demo internal Employee: one persisted application command, no unauthorised follow-up Operations write and no false error from that side effect.
- Real Auth-bound Employee: manager-task creation still attempted.
- Non-demo internal account: no widening of the exception.
- Failed application transaction: still fails closed.
- Next manager visit: manager's existing Operations route reconciles the committed review action. The direct approvals queue is already grounded in canonical application state.

## Limits
A genuine network timeout, ended authentication session, corrupt response or uncertain authoritative database write can still legitimately show the recovery modal. Do not remove that protection or silently replay potentially committed submissions. The fix addresses the proven *post-commit side-effect* failure, not all possible connectivity failures.
