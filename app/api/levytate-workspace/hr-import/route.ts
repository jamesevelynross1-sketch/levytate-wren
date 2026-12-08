import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { levytateBetaSessionCookie } from "@/lib/levytate/config/beta-access";
import { readAuthorisedLevyTateBetaSession } from "@/lib/server/levytate-authorised-session";
import {
  assertExpectedAccount,
  ClientRequestError,
  readAuthenticatedJson,
} from "@/lib/server/levytate-request-boundary";
import {
  getLevyTateSupabaseConfig,
  supabaseFetchJson,
  supabaseSelect,
} from "@/lib/server/levytate-supabase";
import {
  hrFields,
  type HrField,
  type HrRow,
} from "@/lib/levytate/mvp/hr-spreadsheet";
import { planHrImport, type HrLink } from "@/lib/levytate/mvp/hr-plan";
import type { MvpEmployee, MvpRole } from "@/lib/levytate/mvp/workspace";

type Directory = {
  employees: MvpEmployee[];
  roles: MvpRole[];
  links: HrLink[];
  openReviews: string[];
  accounts: { email: string; role: string }[];
  stamp: string;
  actor: string;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function readRows(input: unknown): HrRow[] {
  if (!Array.isArray(input) || !input.length || input.length > 500)
    throw new ClientRequestError("Review up to 500 employees at a time.", 422);
  const lines = new Set<number>();
  return input.map((raw) => {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      !Number.isInteger(raw.line) ||
      raw.line < 2 ||
      raw.line > 501 ||
      lines.has(raw.line)
    )
      throw new ClientRequestError("Invalid employee row.", 422);
    lines.add(raw.line);
    if (
      Object.keys(raw).some((k) => k !== "line" && !Object.hasOwn(hrFields, k))
    )
      throw new ClientRequestError("An unsupported field was submitted.", 422);
    const row: HrRow = { line: raw.line };
    for (const field of Object.keys(hrFields) as HrField[]) {
      if (raw[field] === undefined) continue;
      const max = ["external", "managerExternal"].includes(field) ? 120 : 254;
      if (
        typeof raw[field] !== "string" ||
        raw[field].length > max ||
        /[\u0000-\u001f\u007f]/.test(raw[field])
      )
        throw new ClientRequestError(
          "Check the length and characters in row " + raw.line + ".",
          422,
        );
      row[field] = raw[field].trim();
    }
    return row;
  });
}
export async function POST(request: Request) {
  try {
    const session = await readAuthorisedLevyTateBetaSession(
      (await cookies()).get(levytateBetaSessionCookie)?.value,
    );
    if (!session)
      return json({ message: "Sign in to your employer workspace." }, 401);
    if (session.authMode !== "supabase_email" || !session.authSubject)
      return json({ message: "Verified employer access is required." }, 403);
    assertExpectedAccount(request, session.email);
    const org = request.headers.get("x-levytate-organisation");
    if (!org || !uuid.test(org) || !request.headers.get("x-levytate-account"))
      return json(
        { message: "Reopen the import in your employer workspace." },
        409,
      );
    const body = await readAuthenticatedJson(
      request,
      session.email,
      1024 * 1024,
    );
    const { source, action, importId } = body;
    if (
      (source !== "generic" && source !== "hibob") ||
      (action !== "preview" && action !== "apply") ||
      typeof importId !== "string" ||
      !uuid.test(importId)
    )
      throw new ClientRequestError("Invalid import request.", 422);
    const rows = readRows(body.rows);
    const config = getLevyTateSupabaseConfig();
    if (!config)
      throw new ClientRequestError(
        "The employer directory is unavailable.",
        503,
      );
    const args = {
      p_org: org,
      p_subject: session.authSubject,
      p_source: source,
    };
    const directory = await supabaseFetchJson<Directory>(
      config,
      "rpc/levytate_hr_import_context",
      { method: "POST", body: JSON.stringify(args) },
    );
    const requestHash = digest(["hr-directory", source, rows, body.token]);
    if (action === "apply") {
      const [prior] = await supabaseSelect<{
        actor_user_id: string;
        payload_hash: string;
        imported_count: number;
      }>(
        config,
        "levytate_people_import_receipts",
        new URLSearchParams({
          organisation_id: "eq." + org,
          import_id: "eq." + importId,
          select: "actor_user_id,payload_hash,imported_count",
          limit: "1",
        }),
      );
      if (prior) {
        if (
          prior.actor_user_id !== directory.actor ||
          prior.payload_hash !== requestHash
        )
          return json(
            { message: "This import was already used. Start a fresh preview." },
            409,
          );
        return json({ saved: true, count: prior.imported_count });
      }
    }
    const plan = planHrImport(
      rows,
      directory.employees,
      directory.roles,
      directory.links,
      new Set(directory.openReviews),
      (identity) => "hr_" + digest([org, source, identity]).slice(0, 32),
      new Date().toISOString().slice(0, 10),
      new Map(directory.accounts.map((a) => [a.email, a.role])),
    );
    const token = digest([
      org,
      directory.actor,
      source,
      rows,
      directory.stamp,
      plan.changes,
    ]);
    if (action === "preview") return json({ rows: plan.review, token });
    if (body.token !== token)
      return json(
        {
          message:
            "The directory has changed. Preview again before confirming.",
        },
        409,
      );
    if (plan.review.some((r) => r.state === "Issue"))
      return json(
        { message: "Resolve every flagged row before importing." },
        422,
      );
    if (!plan.changes.length) return json({ saved: true, count: 0 });
    const count = await supabaseFetchJson<number>(
      config,
      "rpc/levytate_apply_hr_import",
      {
        method: "POST",
        body: JSON.stringify({
          ...args,
          p_stamp: directory.stamp,
          p_import_id: importId,
          p_hash: requestHash,
          p_changes: plan.changes.map((c) => ({
            after: c.after,
            external: c.external,
          })),
        }),
      },
    );
    return json({ saved: true, count });
  } catch (error) {
    if (error instanceof ClientRequestError)
      return json({ message: error.message }, error.status);
    const code = error instanceof Error ? error.message.split(" ")[0] : "";
    if (code === "PT403")
      return json(
        {
          message:
            "An active Apprenticeship Lead or Employer Admin is required.",
        },
        403,
      );
    if (["PT409", "23505", "40001", "40P01"].includes(code))
      return json(
        { message: "A directory record changed. Preview the file again." },
        409,
      );
    if (["PT422", "23503", "23514"].includes(code))
      return json(
        {
          message:
            "Review employee identities and manager relationships. The import was rolled back.",
        },
        422,
      );
    return json(
      {
        message:
          "The import could not be confirmed. Keep this preview and retry.",
      },
      503,
    );
  }
}
