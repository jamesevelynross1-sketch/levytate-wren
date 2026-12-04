/**
 * A durable application command is the transaction boundary. Deriving a
 * manager Operations task happens afterwards, so its failure must not turn
 * an already-committed submission into a failed client mutation.
 *
 * The isolated three-role sales demo uses internal validation accounts that
 * deliberately have no Supabase Auth subject. The Operations SQL function
 * rejects Employee-created review actions for unbound identities. The
 * manager's canonical Approvals queue still reads the committed application.
 * Do not relax that database identity rule for demo convenience.
 */
export type ApplicationReviewSyncContext = {
  authMode?: "internal_beta" | "supabase_email";
  workspaceTemplate?: string | null;
  actorRole: string;
  authSubject?: string | null;
};

export type ApplicationReviewSyncOutcome = "synced" | "demo_requires_manager_reconciliation" | "sync_needs_reconciliation";

export function needsManagerReconciliation(context: ApplicationReviewSyncContext) {
  return context.authMode === "internal_beta"
    && context.workspaceTemplate === "levytate-sales-demo-v1"
    && context.actorRole === "Employee"
    && !context.authSubject;
}

export async function commitApplicationWithReviewSync(
  context: ApplicationReviewSyncContext,
  commit: () => Promise<void>,
  synchronise: () => Promise<unknown>,
  onReconciliationNeeded: (reason: "sync_error") => void = () => undefined,
): Promise<ApplicationReviewSyncOutcome> {
  // Never swallow a rejection of the authoritative application transaction.
  await commit();

  // The demo Employee is allowed to submit an application, but must not
  // create privileged manager review tasks using an unbound demo identity.
  if (needsManagerReconciliation(context)) return "demo_requires_manager_reconciliation";

  // The direct manager can reconcile review tasks from the committed
  // application on the manager Operations route. This post-commit projection
  // must never invalidate or cause replay of the already-saved submission.
  try {
    await synchronise();
    return "synced";
  } catch {
    onReconciliationNeeded("sync_error");
    return "sync_needs_reconciliation";
  }
}
