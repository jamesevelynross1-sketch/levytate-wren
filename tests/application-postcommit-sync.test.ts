import { describe, expect, it, vi } from "vitest";
import { commitApplicationWithReviewSync, needsManagerReconciliation } from "@/lib/levytate/mvp/application-postcommit-sync";

const demoEmployee = {
  authMode: "internal_beta" as const,
  workspaceTemplate: "levytate-sales-demo-v1",
  actorRole: "Employee",
  authSubject: null,
};
const genuineEmployee = { ...demoEmployee, authMode: "supabase_email" as const, authSubject: "fictional-subject" };

describe("committed applications must not be reported as failed by secondary manager task sync", () => {
  it("skips disallowed Operations writes for the exact unbound sales-demo employee", async () => {
    const persist=vi.fn().mockResolvedValue(undefined);
    const synchronise=vi.fn().mockRejectedValue(new Error("PT403: unbound demo identity"));
    const warn=vi.fn();
    expect(needsManagerReconciliation(demoEmployee)).toBe(true);
    const outcome=await commitApplicationWithReviewSync(demoEmployee,persist,synchronise,warn);
    expect(outcome).toBe("demo_requires_manager_reconciliation");
    expect(persist).toHaveBeenCalledTimes(1);
    expect(synchronise).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not skip the actual auth-bound employee, even in a demo workspace", async () => {
    const persist=vi.fn().mockResolvedValue(undefined);
    const synchronise=vi.fn().mockResolvedValue(undefined);
    expect(needsManagerReconciliation(genuineEmployee)).toBe(false);
    expect(await commitApplicationWithReviewSync(genuineEmployee,persist,synchronise)).toBe("synced");
    expect(synchronise).toHaveBeenCalledTimes(1);
  });

  it("does not bypass operations checks in another employer or production-facing workspace", async () => {
    const context={...demoEmployee,workspaceTemplate:"levytate-client-v1"};
    const persist=vi.fn().mockResolvedValue(undefined);
    const synchronise=vi.fn().mockResolvedValue(undefined);
    expect(needsManagerReconciliation(context)).toBe(false);
    expect(await commitApplicationWithReviewSync(context,persist,synchronise)).toBe("synced");
    expect(synchronise).toHaveBeenCalledTimes(1);
  });

  it("does not present a successfully committed application as a failed save when follow-up sync fails", async () => {
    let committed=false;
    const persist=vi.fn(async()=>{committed=true;});
    const synchronise=vi.fn().mockRejectedValue(new Error("Transient downstream failure"));
    const warn=vi.fn();
    const outcome=await commitApplicationWithReviewSync(genuineEmployee,persist,synchronise,warn);
    expect(outcome).toBe("sync_needs_reconciliation");
    expect(committed).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(synchronise).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith("sync_error");
  });

  it("still refuses to claim success when the application command itself fails", async () => {
    const persist=vi.fn().mockRejectedValue(new Error("Expected revision conflict"));
    const synchronise=vi.fn();
    await expect(commitApplicationWithReviewSync(demoEmployee,persist,synchronise)).rejects.toThrow("Expected revision conflict");
    expect(synchronise).not.toHaveBeenCalled();
  });

  it("does not create a second application command when the optional task projection fails", async () => {
    const commits=new Set<string>();
    const persist=vi.fn(async()=>{commits.add("Taylor:revision-0:save_and_submit");});
    const synchronise=vi.fn().mockRejectedValue(new Error("Operations unavailable"));
    await commitApplicationWithReviewSync(genuineEmployee,persist,synchronise);
    expect(commits.size).toBe(1);
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
