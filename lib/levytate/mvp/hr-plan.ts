import type { HrRow } from "./hr-spreadsheet";
import {
  normalisePeopleRecord,
  validatePeopleChanges,
} from "./people-validation";
import type { MvpEmployee, MvpRole } from "./workspace";

export type HrLink = { external_id: string; employee_id: string };
export type HrReview = {
  line: number;
  name: string;
  state: "New" | "Changed" | "Unchanged" | "Issue";
  detail: string;
  managerProblem?: boolean;
};
export type HrPreview = { rows: HrReview[]; token: string; saved?: boolean };
type Change = {
  before?: MvpEmployee;
  after: MvpEmployee;
  external: string;
  previousLink: string;
  line: number;
};
const key = (s?: string) => (s ?? "").trim().toLowerCase();
const label = {
  name: "name",
  employeeNumber: "employee number",
  email: "email",
  jobTitle: "job title",
  department: "department",
  site: "site",
  roleId: "role mapping",
  managerId: "line manager",
  platformRole: "directory role",
} as const;

export function planHrImport(
  rows: HrRow[],
  existing: MvpEmployee[],
  roles: Pick<MvpRole, "id" | "title" | "status">[],
  links: HrLink[],
  openReviews: Set<string>,
  idFor: (key: string) => string,
  today: string,
  accountRoles = new Map<string, string>(),
) {
  const byId = new Map(existing.map((e) => [e.id, e]));
  const byEmail = new Map(existing.map((e) => [key(e.email), e.id]));
  const byNumber = new Map(existing.map((e) => [key(e.employeeNumber), e.id]));
  const byExternal = new Map(links.map((l) => [l.external_id, l.employee_id]));
  const linkFor = new Map(links.map((l) => [l.employee_id, l.external_id]));
  const fileEmail = new Map<string, string>(),
    fileExternal = new Map<string, string>(),
    used = new Set<string>();
  const review: HrReview[] = [],
    changes: Change[] = [];
  const requiringManager = new Set<string>();
  const issues = new Map<
    number,
    { message: string; managerProblem?: boolean }
  >();
  const pending = rows.map((row) => {
    const email = key(row.email),
      external = row.external ?? "",
      number = key(row.number);
    const matches = new Set(
      [
        byEmail.get(email),
        external ? byExternal.get(external) : undefined,
        number ? byNumber.get(number) : undefined,
      ].filter((v): v is string => !!v),
    );
    const matched = [...matches][0];
    const id = matched ?? idFor(external ? "id:" + external : "email:" + email);
    const before = byId.get(id);
    const problem = (message: string) => issues.set(row.line, { message });
    if (matches.size > 1)
      problem(
        "The work email, HR ID and employee number identify different people.",
      );
    else if (
      used.has(id) ||
      fileEmail.has(email) ||
      (external && fileExternal.has(external))
    )
      problem("This person, work email or HR ID appears twice in the file.");
    else if (before && !matched)
      problem(
        "This identifier already exists. Verify the HR identity before proceeding.",
      );
    else if (before && key(before.email) !== email)
      problem(
        "Work email has changed. Verify the identity and update the account separately, then re-import.",
      );
    else if (before?.status === "Archived")
      problem(
        "This person is archived. Review their record separately before importing.",
      );
    else if (external && linkFor.has(id) && linkFor.get(id) !== external)
      problem("This person already has a different HR ID for this source.");
    used.add(id);
    fileEmail.set(email, id);
    if (external) fileExternal.set(external, id);
    return { row, before, id, email, external };
  });
  const names = new Map<string, Set<string>>();
  for (const person of [
    ...existing,
    ...pending.map(({ row, id }) => ({
      id,
      name: row.name || [row.first, row.last].filter(Boolean).join(" "),
    })),
  ]) {
    const name = key(person.name),
      matches = names.get(name) ?? new Set<string>();
    matches.add(person.id);
    names.set(name, matches);
  }
  const managers = pending.map(({ row }) => {
    const nameAsEmail = key(row.managerName).includes("@")
      ? key(row.managerName)
      : "";
    const email = key(row.managerEmail) || nameAsEmail,
      external = row.managerExternal;
    const em = email ? (fileEmail.get(email) ?? byEmail.get(email)) : undefined;
    const ex = external
      ? (fileExternal.get(external) ?? byExternal.get(external))
      : undefined;
    const named = names.get(key(row.managerName));
    const namedId = named?.size === 1 ? [...named][0] : undefined;
    if (
      (row.managerName && !email && !external && !namedId) ||
      (email && !em) ||
      (external && !ex) ||
      (em && ex && em !== ex)
    ) {
      issues.set(row.line, {
        message:
          "Choose an existing manager or correct the manager identifier in your file.",
        managerProblem: true,
      });
    }
    const id = em ?? ex ?? namedId;
    if (id) requiringManager.add(id);
    return id;
  });
  pending.forEach(({ row, before, id, email, external }, index) => {
    let name = (
      row.name || [row.first, row.last].filter(Boolean).join(" ")
    ).trim();
    try {
      const issue = issues.get(row.line);
      if (issue) throw Error(issue.message);
      if (!name || !row.title || !row.department)
        throw Error("Name, job title and department are required.");
      const flag = key(row.managerFlag);
      if (flag && !["true", "yes", "1", "false", "no", "0"].includes(flag))
        throw Error("Use Yes or No in the manager column.");
      if (["false", "no", "0"].includes(flag) && requiringManager.has(id))
        throw Error(
          "This person has direct reports but is marked as a non-manager.",
        );
      const manager =
        requiringManager.has(id) || ["true", "yes", "1"].includes(flag);
      if (
        manager &&
        before &&
        !["Line Manager", "Employee"].includes(before.platformRole)
      )
        throw Error(
          "This existing role needs a separate review before assigning direct reports.",
        );
      const directoryRole = manager
        ? "Line Manager"
        : (before?.platformRole ?? "Employee");
      const accountRole = accountRoles.get(email);
      if (
        accountRole &&
        ((before && before.platformRole !== directoryRole) ||
          (!before && accountRole !== directoryRole))
      ) {
        throw Error(
          "This work email has a prepared account. Review its role separately before changing the reporting structure.",
        );
      }
      const matches = roles.filter(
        (r) => r.status === "Active" && key(r.title) === key(row.title),
      );
      if (matches.length > 1 && before?.jobTitle !== row.title)
        throw Error(
          "The job title matches several active roles. Resolve the role mapping first.",
        );
      const after = normalisePeopleRecord({
        id,
        name,
        email,
        jobTitle: row.title,
        department: row.department,
        site: row.site || before?.site || "",
        employeeNumber:
          row.number ||
          before?.employeeNumber ||
          "EMP-" + id.slice(-12).toUpperCase(),
        roleId:
          before?.jobTitle === row.title
            ? before.roleId
            : (matches[0]?.id ?? ""),
        managerId: managers[index] || before?.managerId || "",
        platformRole: directoryRole,
        status: before?.status ?? "Active",
        startDate: before?.startDate ?? today,
        createdAt: before?.createdAt ?? today + "T00:00:00Z",
        updatedAt: before?.updatedAt ?? today + "T00:00:00Z",
      });
      const changed: string[] = (Object.keys(label) as (keyof typeof label)[])
        .filter((k) => before && before[k] !== after[k])
        .map((k) => label[k]);
      const newLink = external && linkFor.get(id) !== external;
      if (newLink) changed.push("HR ID");
      const state = !before ? "New" : changed.length ? "Changed" : "Unchanged";
      const details = !before
        ? ([after.platformRole] as string[])
        : (changed as string[]);
      if (before && before.managerId !== after.managerId) {
        const managerName = (mid: string) =>
          pending.find((p) => p.id === mid)?.row.name ??
          byId.get(mid)?.name ??
          (mid || "unassigned");
        details.push(
          managerName(before.managerId) + " → " + managerName(after.managerId),
        );
      }
      if (before && before.managerId !== after.managerId && openReviews.has(id))
        details.push("open manager approval — review the handover");
      if (state !== "Unchanged")
        changes.push({
          before,
          after,
          external,
          previousLink: linkFor.get(id) ?? "",
          line: row.line,
        });
      review.push({ line: row.line, name, state, detail: details.join(", ") });
    } catch (error) {
      name ||= "Employee";
      review.push({
        line: row.line,
        name,
        state: "Issue",
        detail: error instanceof Error ? error.message : "Check this row.",
        managerProblem: issues.get(row.line)?.managerProblem,
      });
    }
  });
  if (changes.length && !review.some((row) => row.state === "Issue")) {
    try {
      validatePeopleChanges(
        changes.map((c) => c.after),
        existing,
        roles,
      );
    } catch (error) {
      review.push({
        line: 0,
        name: "Reporting structure",
        state: "Issue",
        detail:
          error instanceof Error ? error.message : "Check reporting lines.",
      });
    }
  }
  return { review, changes };
}
