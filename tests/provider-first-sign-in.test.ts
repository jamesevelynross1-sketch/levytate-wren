import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isStagingProviderFirstSignIn } from "@/lib/levytate/provider-sign-in-policy";

const eligible = {
  vercelEnv: "preview",
  branch: "codex/levytate-free-staging-20261124",
  active: true,
  authSubject: null,
  bindingStatus: "pending",
};

describe("provider email identity first-sign-in boundary", () => {
  it("allows only an active, authorised pending member on the isolated sales demo preview", () => {
    expect(isStagingProviderFirstSignIn(eligible)).toBe(true);
  });
  it("never creates identities outside the exact staging preview", () => {
    for (const value of [
      { vercelEnv: "production" },
      { vercelEnv: "development" },
      { branch: "demo/wren" },
      { branch: "main" },
      { active: false },
      { authSubject: "2c97b802-29dc-4d77-97f9-3e7a314c03f9" },
      { bindingStatus: "bound" },
      { bindingStatus: "revoked" },
    ]) expect(isStagingProviderFirstSignIn({ ...eligible, ...value })).toBe(false);
  });
  it("retains the membership gate, verified callback and distinct provider role", () => {
    const auth = readFileSync(new URL("../lib/server/levytate-provider-auth.ts", import.meta.url), "utf8");
    expect(auth).toContain("memberships.length !== 1");
    expect(auth).toContain("hasProviderWorkspaceAccess(memberships[0])");
    expect(auth).toContain("findProviderMembershipsBySubject(auth.user.id)");
    expect(auth).toContain("auth_binding_status: \"bound\"");
    expect(auth).toContain('!["email", "magiclink"].includes(type)');
    expect(auth).toContain("isStagingProviderFirstSignIn(");
  });
});
