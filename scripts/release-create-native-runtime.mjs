/** Reproducible LOCAL-only recovery from Git. No prior runtime, ledger or data is copied. */
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, constants } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { assertRuntimeDirectory, existsWithoutFollowing, canonicalExpectedMigrations, verifyExactMigrationFiles, reviewedBootstrapManifestSha256, readRegularFile, sha256 } from "./release-native-migration-gate.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const runtime = process.env.RELEASE_LOCAL_RUNTIME;
assertRuntimeDirectory(runtime);
if (["project", "reviewed-project", "home", "private-stack-state.json", "runtime-source-evidence.json", "private-app-secrets.json"].some(name => existsWithoutFollowing(`${runtime}/${name}`))) throw new Error("Existing runtime is preserved; choose a fresh empty runtime");
if (!existsWithoutFollowing(`${runtime}/supabase`)) throw new Error("Install a published-checksum-verified native-capable CLI inside this runtime first");
const cliSha256 = sha256(readRegularFile(`${runtime}/supabase`, 128 * 1024 * 1024));
const { verified, expected } = await canonicalExpectedMigrations(repository);
mkdirSync(`${runtime}/home`, { mode: 0o700 });
const env = { PATH: process.env.PATH, HOME: process.env.HOME, SUPABASE_HOME: `${runtime}/home`, SUPABASE_EXPERIMENTAL_STACK: "1" };
const version = execFileSync(`${runtime}/supabase`, ["--version"], { env, encoding: "utf8" }).trim();
if (version !== "2.122.1") throw new Error("This local harness requires reviewed Supabase CLI 2.122.1");
execFileSync(process.execPath, [resolve(repository, "scripts/build-fresh-supabase-bootstrap.mjs"), "--output", `${runtime}/reviewed-project`], { encoding: "utf8" });
for (const migration of verified.manifest.migrations) {
  const bytes = readFileSync(resolve(repository, migration.path));
  if (createHash("sha256").update(bytes).digest("hex") !== migration.sha256) throw new Error("Release migration changed after verification");
  copyFileSync(resolve(repository, migration.path), `${runtime}/reviewed-project/supabase/migrations/${basename(migration.path)}`, constants.COPYFILE_EXCL);
}
verifyExactMigrationFiles(`${runtime}/reviewed-project/supabase/migrations`, expected);
mkdirSync(`${runtime}/project/supabase/migrations`, { recursive: true, mode: 0o700 });
// Minimal local config: no remote, no open registration, no external sender,
// no inherited service credentials, no auto-seed and no optional live modules.
const config = `project_id = "levytate-release-${randomBytes(6).toString("hex")}"
[experimental]
stack = true
[api]
enabled = true
schemas = ["public"]
extra_search_path = ["public", "extensions"]
max_rows = 1000
[db]
major_version = 17
health_timeout = "2m"
[db.migrations]
enabled = true
[db.seed]
enabled = false
sql_paths = []
[auth]
enabled = true
site_url = "http://localhost:3107"
additional_redirect_urls = ["http://localhost:3107/levytate/auth/callback", "http://localhost:3107/levytate/provider/auth/callback"]
enable_signup = false
enable_anonymous_sign_ins = false
enable_refresh_token_rotation = true
refresh_token_reuse_interval = 10
[auth.mfa.totp]
enroll_enabled = true
verify_enabled = true

[auth.email]
# CLI 2.122.1 maps this flag to the email-provider switch (Supabase CLI #7055).
# Public registration remains disabled by auth.enable_signup above.
enable_signup = true
enable_confirmations = true
double_confirm_changes = true
max_frequency = "1s"
otp_expiry = 3600
[auth.hook.send_email]
enabled = true
uri = "http://127.0.0.1:3117/email"
secrets = "env(RELEASE_EMAIL_HOOK_SECRET)"
[local_smtp]
enabled = true
[storage]
enabled = true
file_size_limit = "50MiB"
[realtime]
enabled = false
[studio]
enabled = false
[edge_runtime]
enabled = false
[analytics]
enabled = false
`;
writeFileSync(`${runtime}/project/supabase/config.toml`, config, { mode: 0o600 });
writeFileSync(`${runtime}/private-app-secrets.json`, JSON.stringify({ hookSecret: randomBytes(32).toString("base64"), sessionSecret: randomBytes(48).toString("base64url") }), { flag: "wx", mode: 0o600 });
writeFileSync(`${runtime}/runtime-source-evidence.json`, `${JSON.stringify({ formatVersion: 2, cli: version, cliSha256, startupRequiresEmptyActiveMigrations: true, activeMigrationCount: 0, configSha256: createHash("sha256").update(config).digest("hex"), bootstrapManifest: reviewedBootstrapManifestSha256, version, sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repository, encoding: "utf8" }).trim(), bootstrapConvergence: verified.bootstrap.convergence.sha256, candidateManifest: verified.manifestSha256, migrationCount: verified.manifest.migrations.length + 2, excludes038: true, hostedExecutionAuthorised: false }, null, 2)}\n`, { flag: "wx", mode: 0o600 });
console.log(JSON.stringify({ prepared: runtime, cli: version, reviewedMigrations: expected.length, activeMigrations: 0, startupRequiresEmptyActiveMigrations: true, databaseCopied: false, hostedConnection: false }));
