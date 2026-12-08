import { parseCsv } from "./people-import";

export const hrFields = {
  name: "Full name",
  first: "First name",
  last: "Last name",
  email: "Work email",
  title: "Job title",
  department: "Department",
  site: "Site",
  external: "HR employee ID",
  number: "Employee / payroll number",
  managerEmail: "Manager work email",
  managerExternal: "Manager HR ID",
  managerName: "Manager name",
  managerFlag: "Is a line manager?",
} as const;
export type HrField = keyof typeof hrFields;
export type Mapping = Partial<Record<HrField, number>>;
export type HrRow = Partial<Record<HrField, string>> & { line: number };
export type HrSource = "generic" | "hibob";
export type HrSheet = { name: string; data: string[][] };

const aliases: Record<HrField, string[]> = {
  name: ["name", "full name", "employee name", "display name", "staff name"],
  first: ["first name", "forename", "given name"],
  last: ["last name", "surname", "family name"],
  email: [
    "work email",
    "email",
    "business email",
    "email address",
    "employee email",
    "work email address",
  ],
  title: [
    "job title",
    "position title",
    "position",
    "job role",
    "role title",
    "title",
  ],
  department: [
    "department",
    "department name",
    "team",
    "business unit",
    "division",
  ],
  site: ["site", "location", "work location", "office"],
  external: [
    "hr employee id",
    "employee id",
    "person id",
    "worker id",
    "employee code",
  ],
  number: [
    "employee number",
    "payroll number",
    "payroll id",
    "employee reference",
  ],
  managerEmail: [
    "manager work email",
    "manager email",
    "line manager email",
    "reports to email",
    "supervisor email",
  ],
  managerExternal: [
    "manager hr id",
    "manager id",
    "reports to id",
    "line manager id",
    "supervisor id",
  ],
  managerName: [
    "manager name",
    "line manager",
    "line manager name",
    "reports to",
    "reports to name",
    "manager",
  ],
  managerFlag: [
    "is a line manager",
    "is a manager",
    "is manager",
    "people manager",
  ],
};
const bob: Partial<Record<HrField, string[]>> = {
  external: ["id", "bob id", "bob employee id", "root id"],
  number: ["work employee id in company", "employee id in company"],
  email: ["root email"],
  name: ["root display name"],
  first: ["root first name"],
  last: ["root surname"],
  title: ["work title"],
  department: ["work department"],
  site: ["work site"],
  managerExternal: ["work reports to id", "reports to employee id"],
  managerEmail: ["work reports to email"],
  managerName: ["work reports to display name"],
};
function heading(s: string) {
  return s
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
export function suggestMapping(headers: string[], source: HrSource): Mapping {
  const canonical = headers.map(heading);
  const result: Mapping = {};
  for (const field of Object.keys(hrFields) as HrField[]) {
    const options = [
      ...(source === "hibob" ? (bob[field] ?? []) : []),
      ...aliases[field],
    ];
    const matches = canonical.flatMap((value, index) =>
      options.includes(value) ? [index] : [],
    );
    if (matches.length === 1) result[field] = matches[0];
  }
  return result;
}
export function readTextSheet(text: string): HrSheet {
  if (text.length > 2_000_000) throw Error("Choose a file under 2 MB.");
  const content = text.replace(/^\uFEFF/, "");
  const first = content.split(/[\r\n]/, 1)[0] ?? "";
  const separators = first.replace(/"(?:[^"]|"")*"/g, "");
  const delimiter = separators.includes("\t")
    ? "\t"
    : separators.split(";").length > separators.split(",").length
      ? ";"
      : ",";
  try {
    return { name: "Employee list", data: parseCsv(content, delimiter) };
  } catch {
    throw Error(
      "Check the quotation marks and column separators in your file.",
    );
  }
}
export function mapHrRows(table: string[][], mapping: Mapping): HrRow[] {
  const entries = Object.entries(mapping) as [HrField, number][];
  if (!table.length || table[0].length > 128 || table.length > 501)
    throw Error(
      "Use one heading row, up to 128 columns and up to 500 employees.",
    );
  if (
    mapping.email === undefined ||
    mapping.title === undefined ||
    mapping.department === undefined ||
    (mapping.name === undefined &&
      (mapping.first === undefined || mapping.last === undefined))
  ) {
    throw Error(
      "Match work email, job title, department and either full name or first and last names.",
    );
  }
  if (new Set(entries.map(([, index]) => index)).size !== entries.length)
    throw Error("Match each source column to one field.");
  const rows: HrRow[] = [];
  table.slice(1).forEach((cells, index) => {
    if (!cells.some((value) => value.trim())) return;
    if (cells.length > table[0].length)
      throw Error(
        "Row " + (index + 2) + " contains more cells than the heading row.",
      );
    const row: HrRow = { line: index + 2 };
    for (const [field, column] of entries)
      row[field] = (cells[column] ?? "").trim();
    rows.push(row);
  });
  if (!rows.length)
    throw Error("Include at least one employee below the headings.");
  return rows;
}
