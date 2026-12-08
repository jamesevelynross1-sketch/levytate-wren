import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import readExcel from "read-excel-file/node";
import {
  mapHrRows,
  readTextSheet,
  suggestMapping,
  type HrRow,
} from "@/lib/levytate/mvp/hr-spreadsheet";
import { planHrImport } from "@/lib/levytate/mvp/hr-plan";
import type { MvpEmployee } from "@/lib/levytate/mvp/workspace";
const row: HrRow = {
  line: 2,
  name: "Fictional One",
  email: "one@example.test",
  external: "B001",
  department: "Operations",
  title: "Coordinator",
};
const plan = (
  rows: HrRow[],
  employees: MvpEmployee[] = [],
  links: { employee_id: string; external_id: string }[] = [],
  reviews: string[] = [],
) =>
  planHrImport(
    rows,
    employees,
    [],
    links,
    new Set(reviews),
    (k) => "hr_" + Buffer.from(k).toString("hex"),
    "2026-12-08",
  );

describe("tenant HR directory import", () => {
  it("reads 150 fictional Bob records from native Excel, reimports them twice and changes one manager without replacing People IDs", async () => {
    const sheets = await readExcel(
      readFileSync("tests/fixtures/hr/fictional-directory.xlsx"),
      { parseNumber: (s) => s },
    );
    expect(sheets.map((s) => s.sheet)).toEqual(["Directory", "Notes"]);
    const table = sheets[0].data.map((r) => r.map((v) => String(v ?? "")));
    const rows = mapHrRows(table, suggestMapping(table[0], "hibob"));
    expect(rows[0]).toMatchObject({ external: "B001", number: "00001" });
    expect(JSON.stringify(rows)).not.toContain("Discard this column");
    const first = plan(rows);
    expect(first.review.every((r) => r.state === "New")).toBe(true);
    expect(first.changes).toHaveLength(150);
    const employees = first.changes.map((c) => c.after),
      links = first.changes.map((c) => ({
        employee_id: c.after.id,
        external_id: c.external,
      }));
    for (let i = 0; i < 2; i++)
      expect(plan(rows, employees, links).changes).toHaveLength(0);
    const next = rows.map((r, i) =>
      i === 2 ? { ...r, managerExternal: "B002" } : r,
    );
    const changed = plan(next, employees, links, [employees[2].id]);
    expect(changed.changes).toHaveLength(1);
    expect(changed.changes[0].after).toMatchObject({
      id: employees[2].id,
      managerId: employees[1].id,
    });
    expect(changed.review[2].detail).toContain("open manager approval");
    expect(plan([rows[0]], employees, links).changes).toHaveLength(0);
  });
  it("reads quoted CSV, TSV and custom headings, keeping ID and payroll number separate", () => {
    for (const sep of [",", "\t", ";"]) {
      const sheet = readTextSheet(
        [
          "Person, legal",
          "Work email",
          "Team",
          "Position",
          "Worker id",
          "Payroll number",
        ]
          .map((s) => '"' + s + '"')
          .join(sep) +
          "\n" +
          [
            '"Jones, A"',
            "a@example.test",
            "Sales",
            "Advisor",
            "B7",
            "0012",
          ].join(sep),
      );
      const mapping = suggestMapping(sheet.data[0], "generic");
      mapping.name = 0;
      expect(mapHrRows(sheet.data, mapping)[0]).toMatchObject({
        name: "Jones, A",
        external: "B7",
        number: "0012",
      });
    }
  });
  it("flags conflicting identities, duplicate rows and changed sign-in addresses", () => {
    const [first] = plan([row]).changes;
    const links = [{ employee_id: first.after.id, external_id: "B001" }];
    expect(
      plan([{ ...row, email: "new@example.test" }], [first.after], links)
        .review[0].state,
    ).toBe("Issue");
    expect(
      plan([{ ...row, external: "B123" }], [first.after], links).review[0]
        .state,
    ).toBe("Issue");
    expect(
      plan([row, { ...row, line: 3 }]).review.some((r) => r.state === "Issue"),
    ).toBe(true);
  });
  it("preserves unmapped details and flags ambiguous, unresolved or cyclic managers", () => {
    const [first] = plan([{ ...row, site: "Hull" }]).changes;
    expect(
      plan(
        [row],
        [first.after],
        [{ employee_id: first.after.id, external_id: "B001" }],
      ).changes,
    ).toHaveLength(0);
    expect(
      plan([{ ...row, managerEmail: "missing@example.test" }]).review[0],
    ).toMatchObject({ state: "Issue", managerProblem: true });
    const second = {
      ...row,
      line: 3,
      email: "two@example.test",
      external: "B002",
      managerExternal: "B001",
    };
    expect(
      plan([{ ...row, managerExternal: "B002" }, second]).review.some(
        (r) => r.state === "Issue",
      ),
    ).toBe(true);
    expect(
      plan([
        row,
        second,
        {
          ...row,
          line: 4,
          email: "three@example.test",
          external: "B003",
          managerName: row.name,
        },
      ]).review[2].managerProblem,
    ).toBe(true);
  });
});
