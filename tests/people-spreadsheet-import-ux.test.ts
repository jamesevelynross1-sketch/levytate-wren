import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("employee spreadsheet import UX", () => {
  it("offers visible CSV upload, spreadsheet paste and template", () => {
    const source=readFileSync(new URL("../components/levytate-mvp/EmployeesModule.tsx", import.meta.url),"utf8");
    expect(source).toContain('data-testid="people-import-entry"');
    expect(source).toContain("Upload CSV / TSV");
    expect(source).toContain("Paste from Excel");
    expect(source).toContain("employee-import-template.csv");
    expect(source).toContain("Review employee import");
    expect(source).toContain("Preview · first");
  });
  it("keeps transactional confirmation, preview validation and separate enrolment", () => {
    const source=readFileSync(new URL("../components/levytate-mvp/EmployeesModule.tsx", import.meta.url),"utf8");
    expect(source).toContain("preparePeopleImport(result, data.employees, data.roles");
    expect(source).toContain("importEmployees(peopleImport.importId, peopleImport.employees)");
    expect(source).toContain("peopleImport.result.issues.length");
    expect(source).toContain("No invitations or enrolments are triggered");
    expect(source).toContain("file.size > 2 * 1024 * 1024");
    expect(source).toContain("For Excel (.xlsx), copy and paste");
  });
});
