import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  createLevyTateBetaSession,
  normaliseBetaEmail,
  type LevyTateBetaSession,
} from "@/lib/levytate/config/beta-access";
import {
  demoPerspectiveOptions,
  demoPeopleSetupMessage,
  salesDemoPerspectiveOptions,
  isDemoPerspectiveId,
  type DemoPerspectiveId,
  type DemoPerspectiveOption,
  type DemoRoleSwitcherState,
} from "@/lib/levytate/demo-role-switcher";
import {
  getLevyTateSupabaseConfig,
  supabaseInsert,
  supabaseSelect,
} from "@/lib/server/levytate-supabase";

export const levytateDemoControllerCookie = "levytate_demo_controller";
export const levytateDemoControllerMaxAge = 60 * 30;

const authorisedPreviewBranch = "feature/operational-rbac";
const salesDemoPreviewBranch = "codex/levytate-free-staging-20261124";
const salesDemoSupabaseUrl = "https://njyxfjkzbprowhnuwcud.supabase.co";
const salesDemoWorkspaceTemplate = "levytate-sales-demo-v1";
const controllerPurpose = "levytate-demo-controller-v1";

const personaEmails: Record<DemoPerspectiveId, string> = {
  employer_admin: "admin.demo@levytate.test",
  apprenticeship_lead: "apprenticeshiplead.demo@levytate.test",
  line_manager: "manager.demo@levytate.test",
  employee: "employee.demo@levytate.test",
};

type DemoRuntime = {
  scope: "legacy" | "sales-staging";
  options: readonly DemoPerspectiveOption[];
  organisationId?: string;
};

type OrganisationRow = {
  id: string;
  workspace_template: string | null;
  status: string;
};

type MembershipRow = {
  id: string;
  organisation_id: string;
  email: string;
  role: string;
  active: boolean;
};

type ControllerAuthorisation = {
  purpose: typeof controllerPurpose;
  controllerEmail: string;
  organisationId: string;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
  scope?: DemoRuntime["scope"];
};

type ValidatedDemoContext = {
  authorisation: ControllerAuthorisation;
  controller: MembershipRow;
  currentPerspective: DemoPerspectiveId;
  memberships: Partial<Record<DemoPerspectiveId, MembershipRow>>;
  runtime: DemoRuntime;
};

export class LevyTateDemoRoleSwitcherError extends Error {
  constructor(
    public code: "disabled" | "unauthorised" | "invalid_request" | "configuration" | "unavailable",
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "LevyTateDemoRoleSwitcherError";
  }
}

export function isDemoRoleSwitcherRuntimeEnabled() {
  return getDemoRuntime() !== null;
}

export function isSalesDemoPreviewDeployment() {
  return process.env.VERCEL_ENV?.trim().toLowerCase() === "preview"
    && process.env.VERCEL_GIT_COMMIT_REF?.trim() === salesDemoPreviewBranch;
}

/** The staging demonstration code may authenticate only its three prepared
 * fictional accounts. This gate is mandatory even when the switcher flag or
 * backend configuration is missing, so it cannot fall back to a wider beta gate.
 */
export async function assertSalesDemoLoginAccess(email: string) {
  if (!isSalesDemoPreviewDeployment()) return;
  const runtime = assertRuntimeEnabled();
  const perspective = perspectiveForEmail(email, runtime);
  if (runtime.scope !== "sales-staging" || !perspective) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "Use one of the three prepared demonstration accounts.", 403);
  }
  const cluster = await loadDemoMembershipCluster(normaliseBetaEmail(email), runtime);
  if (perspective !== "employer_admin") {
    const awaitingPeopleRecords = await findUnlinkedDemoPerspectives(runtime, cluster.organisationId);
    assertDemoPersonIsReady(awaitingPeopleRecords, perspective);
  }
}

function getDemoRuntime(): DemoRuntime | null {
  if (process.env.LEVYTATE_DEMO_ROLE_SWITCHER_ENABLED?.trim().toLowerCase() !== "true") return null;

  const vercelEnvironment = process.env.VERCEL_ENV?.trim().toLowerCase();
  if (vercelEnvironment === "production") return null;
  if (vercelEnvironment === "preview") {
    const branch = process.env.VERCEL_GIT_COMMIT_REF?.trim();
    if (branch === authorisedPreviewBranch) return { scope: "legacy", options: demoPerspectiveOptions };
    if (branch !== salesDemoPreviewBranch) return null;
    const organisationId = process.env.LEVYTATE_DEMO_ORGANISATION_ID?.trim() ?? "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organisationId)) return null;
    if (getLevyTateSupabaseConfig()?.url !== salesDemoSupabaseUrl) return null;
    return { scope: "sales-staging", options: salesDemoPerspectiveOptions, organisationId };
  }

  return (
    process.env.NODE_ENV !== "production" &&
    process.env.LEVYTATE_DEMO_ROLE_SWITCHER_LOCAL_ENABLED?.trim().toLowerCase() === "true"
  ) ? { scope: "legacy", options: demoPerspectiveOptions } : null;
}

export async function createDemoControllerAuthorisation(session: LevyTateBetaSession) {
  const runtime = assertRuntimeEnabled();
  assertDemoSession(session, runtime);

  const controllerEmail = runtime.scope === "sales-staging" ? normaliseBetaEmail(session.email) : configuredControllerEmail(runtime);
  if (session.email !== controllerEmail) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "Demo perspectives are unavailable for this session.", 403);
  }

  const cluster = await loadDemoMembershipCluster(controllerEmail, runtime);
  const issuedAt = Date.now();
  const authorisation: ControllerAuthorisation = {
    purpose: controllerPurpose,
    controllerEmail,
    organisationId: cluster.organisationId,
    issuedAt,
    expiresAt: issuedAt + levytateDemoControllerMaxAge * 1000,
    nonce: randomUUID(),
    scope: runtime.scope,
  };

  const token = signControllerAuthorisation(authorisation);
  await auditDemoSwitch(cluster.controller, "demo.controller_authorised", {
    outcome: "authorised",
    permittedRoles: runtime.options.map((option) => option.role),
  });

  return token;
}

export async function getDemoRoleSwitcherState(
  session: LevyTateBetaSession,
  controllerToken: string | undefined,
): Promise<DemoRoleSwitcherState> {
  const runtime = assertRuntimeEnabled();
  // A valid fixed demo identity may still read re-entry guidance after its
  // controller cookie expires. This grants no authority to switch roles.
  const controller = readControllerAuthorisation(controllerToken);
  if (runtime.scope === "sales-staging" && controller?.organisationId !== runtime.organisationId) {
    const currentPerspective = assertDemoSession(session, runtime);
    await loadDemoMembershipCluster(normaliseBetaEmail(session.email), runtime);
    return stateFor(runtime, currentPerspective, 0, true);
  }
  const context = await validateDemoContext(session, controllerToken);
  const awaitingPeopleRecords = await findUnlinkedDemoPerspectives(context.runtime, context.controller.organisation_id);
  return { ...stateFor(context.runtime, context.currentPerspective, context.authorisation.expiresAt), awaitingPeopleRecords };
}

export async function switchDemoPerspective(
  session: LevyTateBetaSession,
  controllerToken: string | undefined,
  requestedPerspective: unknown,
) {
  if (!isDemoPerspectiveId(requestedPerspective)) {
    throw new LevyTateDemoRoleSwitcherError("invalid_request", "Choose an available demo perspective.", 400);
  }

  const context = await validateDemoContext(session, controllerToken);
  const target = context.memberships[requestedPerspective];
  const expected = context.runtime.options.find((option) => option.id === requestedPerspective);
  if (!expected || !target) {
    throw new LevyTateDemoRoleSwitcherError("invalid_request", "Choose an available demo perspective.", 400);
  }
  if (target.role !== expected.role) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "That demo perspective is unavailable.", 403);
  }

  const awaitingPeopleRecords = await findUnlinkedDemoPerspectives(context.runtime, context.controller.organisation_id);
  assertDemoPersonIsReady(awaitingPeopleRecords, requestedPerspective);

  await auditDemoSwitch(context.controller, "demo.perspective_switched", {
    outcome: "successful",
    fromRole: context.runtime.options.find((option) => option.id === context.currentPerspective)?.role,
    targetRole: expected.role,
    targetMembershipId: target.id,
  });

  const sessionToken = await createLevyTateBetaSession(target.email, "beta_user", {
    authMode: "internal_beta",
  });

  return {
    sessionToken,
    state: { ...stateFor(context.runtime, requestedPerspective, context.authorisation.expiresAt), awaitingPeopleRecords },
  };
}

async function validateDemoContext(
  session: LevyTateBetaSession,
  controllerToken: string | undefined,
): Promise<ValidatedDemoContext> {
  const runtime = assertRuntimeEnabled();
  const currentPerspective = assertDemoSession(session, runtime);

  const authorisation = readControllerAuthorisation(controllerToken);
  const authorisedController = authorisation && (runtime.scope === "sales-staging"
    ? authorisation.scope === "sales-staging" && Boolean(perspectiveForEmail(authorisation.controllerEmail, runtime))
    : (!authorisation.scope || authorisation.scope === "legacy") && authorisation.controllerEmail === configuredControllerEmail(runtime));
  if (!authorisation || !authorisedController) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "Your demo perspective authorisation has expired. Sign in again.", 401);
  }

  const cluster = await loadDemoMembershipCluster(authorisation.controllerEmail, runtime);
  if (cluster.organisationId !== authorisation.organisationId) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "The demonstration workspace has changed. Sign in again to switch roles.", 401);
  }

  const currentMembership = cluster.memberships[currentPerspective];
  if (!currentMembership || normaliseBetaEmail(currentMembership.email) !== session.email) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "Demo perspectives are unavailable for this session.", 403);
  }

  return {
    authorisation,
    controller: cluster.controller,
    currentPerspective,
    memberships: cluster.memberships,
    runtime,
  };
}

async function loadDemoMembershipCluster(controllerEmail: string, runtime: DemoRuntime) {
  const uniqueEmails = [...new Set([...runtime.options.map((option) => personaEmails[option.id]), controllerEmail])];
  const rows = await Promise.all(uniqueEmails.map(loadSingleActiveMembership));
  const byEmail = new Map(rows.map((row) => [normaliseBetaEmail(row.email), row]));
  const organisationIds = new Set(rows.map((row) => row.organisation_id));
  if (organisationIds.size !== 1) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "The demo perspectives do not share one authorised workspace.", 403);
  }
  if (runtime.scope === "sales-staging") {
    const organisationId = rows[0].organisation_id;
    if (organisationId !== runtime.organisationId) {
      throw new LevyTateDemoRoleSwitcherError("unauthorised", "The demo perspectives are outside the authorised demonstration workspace.", 403);
    }
    const organisations = await supabaseSelect<OrganisationRow>(requireSupabase(), "levytate_organisations", new URLSearchParams({
      select: "id,workspace_template,status",
      id: `eq.${runtime.organisationId}`,
      limit: "2",
    }));
    if (organisations.length !== 1 || organisations[0].id !== runtime.organisationId || organisations[0].workspace_template !== salesDemoWorkspaceTemplate || organisations[0].status !== "Active") {
      throw new LevyTateDemoRoleSwitcherError("unauthorised", "The demonstration workspace is unavailable.", 403);
    }
  }

  const memberships = Object.fromEntries(
    runtime.options.map((option) => {
      const membership = byEmail.get(personaEmails[option.id]);
      if (!membership || membership.role !== option.role) {
        throw new LevyTateDemoRoleSwitcherError("unauthorised", `The ${option.label} demo perspective is unavailable.`, 403);
      }
      return [option.id, membership];
    }),
  ) as Partial<Record<DemoPerspectiveId, MembershipRow>>;

  const controller = byEmail.get(controllerEmail);
  if (!controller) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "The demo controller is unavailable.", 403);
  }

  return {
    controller,
    memberships,
    organisationId: rows[0].organisation_id,
  };
}

/** Manager and employee workspace reads require an active People record for the
 * signed-in email. Keep the current role usable while a fresh employer imports it. */
async function findUnlinkedDemoPerspectives(runtime: DemoRuntime, organisationId: string): Promise<DemoPerspectiveId[]> {
  if (runtime.scope !== "sales-staging") return [];
  const roles = ["line_manager", "employee"] as const;
  const matches = roles.map((role) => `email.ilike.${personaEmails[role]}`).join(",");
  const people = await supabaseSelect<{ email: string }>(requireSupabase(), "levytate_employees", new URLSearchParams({
    select: "email",
    organisation_id: `eq.${organisationId}`,
    status: "eq.Active",
    or: `(${matches})`,
  }));
  const linked = new Set(people.map((person) => normaliseBetaEmail(person.email)));
  return roles.filter((role) => !linked.has(personaEmails[role]));
}

function assertDemoPersonIsReady(awaitingPeopleRecords: readonly DemoPerspectiveId[], perspective: DemoPerspectiveId) {
  if (awaitingPeopleRecords.includes(perspective)) {
    throw new LevyTateDemoRoleSwitcherError("invalid_request", demoPeopleSetupMessage(perspective), 409);
  }
}

async function loadSingleActiveMembership(email: string) {
  const config = requireSupabase();
  const rows = await supabaseSelect<MembershipRow>(
    config,
    "levytate_users",
    new URLSearchParams({
      select: "id,organisation_id,email,role,active",
      email: `eq.${normaliseBetaEmail(email)}`,
      limit: "2",
    }),
  );
  if (rows.length !== 1 || !rows[0].active || normaliseBetaEmail(rows[0].email) !== normaliseBetaEmail(email)) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "A required demo identity is unavailable.", 403);
  }
  return rows[0];
}

async function auditDemoSwitch(
  controller: MembershipRow,
  action: string,
  metadata: Record<string, unknown>,
) {
  await supabaseInsert(
    requireSupabase(),
    "levytate_audit_events",
    [{
      id: randomUUID(),
      organisation_id: controller.organisation_id,
      actor_email: controller.email,
      actor_role: controller.role,
      entity_type: "demo_role_switch",
      entity_id: controller.id,
      action,
      summary: action === "demo.controller_authorised"
        ? "Preview demo controller authorised."
        : "Preview demo perspective switched.",
      metadata,
      created_at: new Date().toISOString(),
    }],
    { prefer: "return=minimal" },
  );
}

function stateFor(runtime: DemoRuntime, currentPerspective: DemoPerspectiveId, expiresAt: number, requiresReauthentication = false): DemoRoleSwitcherState {
  const current = runtime.options.find((option) => option.id === currentPerspective);
  if (!current) {
    throw new LevyTateDemoRoleSwitcherError("unavailable", "Demo perspectives are temporarily unavailable.", 503);
  }
  return {
    enabled: true,
    currentPerspective,
    currentRole: current.role,
    expiresAt,
    options: runtime.options,
    requiresReauthentication,
  };
}

function perspectiveForEmail(email: string, runtime: DemoRuntime) {
  const normalised = normaliseBetaEmail(email);
  return runtime.options.find((option) => personaEmails[option.id] === normalised)?.id ?? null;
}

function assertDemoSession(session: LevyTateBetaSession, runtime: DemoRuntime) {
  const perspective = perspectiveForEmail(session.email, runtime);
  if (session.authMode !== "internal_beta" || session.expiresAt <= Date.now() || !perspective) {
    throw new LevyTateDemoRoleSwitcherError("unauthorised", "Demo perspectives are unavailable for this session.", 403);
  }
  return perspective;
}

function configuredControllerEmail(runtime: DemoRuntime) {
  const email = normaliseBetaEmail(process.env.LEVYTATE_DEMO_CONTROLLER_EMAIL ?? "");
  if (!email.endsWith(".test") || !perspectiveForEmail(email, runtime)) {
    throw new LevyTateDemoRoleSwitcherError("configuration", "Demo perspectives are temporarily unavailable.", 503);
  }
  return email;
}

function assertRuntimeEnabled() {
  const runtime = getDemoRuntime();
  if (!runtime) {
    throw new LevyTateDemoRoleSwitcherError("disabled", "Not found.", 404);
  }
  return runtime;
}

function requireSupabase() {
  const config = getLevyTateSupabaseConfig();
  if (!config) {
    throw new LevyTateDemoRoleSwitcherError("configuration", "Demo perspectives are temporarily unavailable.", 503);
  }
  return config;
}

function controllerSecret() {
  const secret = process.env.LEVYTATE_DEMO_ROLE_SWITCHER_SECRET?.trim() ?? "";
  if (secret.length < 32) {
    throw new LevyTateDemoRoleSwitcherError("configuration", "Demo perspectives are temporarily unavailable.", 503);
  }
  return secret;
}

function signControllerAuthorisation(authorisation: ControllerAuthorisation) {
  const payload = Buffer.from(JSON.stringify(authorisation)).toString("base64url");
  const signature = createHmac("sha256", controllerSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function readControllerAuthorisation(token: string | undefined) {
  try {
    if (!token) return null;
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) return null;
    const expected = createHmac("sha256", controllerSecret()).update(payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<ControllerAuthorisation>;
    if (
      value.purpose !== controllerPurpose ||
      typeof value.controllerEmail !== "string" ||
      typeof value.organisationId !== "string" ||
      typeof value.issuedAt !== "number" ||
      typeof value.expiresAt !== "number" ||
      typeof value.nonce !== "string" ||
      value.expiresAt <= Date.now() ||
      value.expiresAt <= value.issuedAt ||
      value.issuedAt > Date.now() + 60_000 ||
      value.expiresAt - value.issuedAt > levytateDemoControllerMaxAge * 1000
    ) return null;
    return value as ControllerAuthorisation;
  } catch {
    return null;
  }
}
