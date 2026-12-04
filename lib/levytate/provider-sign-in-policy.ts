/**
 * Strictly staged provider first sign-in: only a pre-provisioned, active,
 * unbound membership may create its Supabase Auth identity by email OTP.
 *
 * This never creates a membership, provider or employer permission. The
 * callback still verifies the token and binds a unique Auth subject.
 */
export function isStagingProviderFirstSignIn(input: {
  vercelEnv: string | undefined;
  branch: string;
  active: boolean;
  authSubject: string | null;
  bindingStatus: string | null;
}): boolean {
  return input.vercelEnv === "preview"
    && input.branch === "codex/levytate-free-staging-20261124"
    && input.active === true
    && input.authSubject === null
    && input.bindingStatus === "pending";
}
