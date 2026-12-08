import { readFileSync } from "node:fs";

export async function checkHrImport(page, wizard) {
  const bytes = readFileSync("tests/fixtures/hr/fictional-directory.xlsx");
  async function open() {
    await wizard
      .getByRole("button", { name: "Import from your HR system", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("combobox", { name: "HR system", exact: true })
      .selectOption("hibob");
    return dialog;
  }
  async function workbook() {
    const dialog = await open();
    await dialog.getByLabel("Employee export").setInputFiles({
      name: "fictional-directory.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: bytes,
    });
    await dialog
      .getByRole("combobox", { name: "Worksheet", exact: true })
      .selectOption({ label: "Directory" });
    await dialog.getByRole("button", { name: "Preview changes" }).click();
    return dialog;
  }
  console.log("Checking the workbook through the Line managers step");
  await wizard.getByTestId("setup-step-managers").click();
  let dialog = await workbook();
  await dialog
    .getByRole("status")
    .filter({ hasText: "150 new · 0 changed · 0 unchanged · 0 issues" })
    .waitFor();
  console.log("Confirming reviewed changes in the synthetic directory");
  await dialog.getByRole("button", { name: "Confirm import" }).click();
  await wizard
    .getByText("150 People records saved.", { exact: true })
    .waitFor({ timeout: 60000 });
  await wizard.getByTestId("setup-step-employees").click();
  console.log("Checking unchanged uploads through the Employees step");
  for (let i = 0; i < 2; i++) {
    dialog = await workbook();
    await dialog
      .getByRole("status")
      .filter({ hasText: "0 new · 0 changed · 150 unchanged · 0 issues" })
      .waitFor();
    await dialog
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
  }
  dialog = await open();
  await dialog.getByRole("button", { name: "Paste spreadsheet rows" }).click();
  await dialog
    .getByLabel("Rows including headings")
    .fill(
      "id\tdisplayName\temail\twork.title\twork.department\twork.reportsTo.id\nB003\tFictional Person 3\tperson3@example.test\tCoordinator\tOperations\tB002",
    );
  await dialog.getByRole("button", { name: "Use pasted rows" }).click();
  await dialog.getByRole("button", { name: "Preview changes" }).click();
  await dialog
    .getByRole("status")
    .filter({ hasText: "0 new · 1 changed · 0 unchanged · 0 issues" })
    .waitFor();
  await dialog.getByText(/Fictional Person 1 → Fictional Person 2/).waitFor();
  console.log("Confirming reviewed changes in the synthetic directory");
  await dialog.getByRole("button", { name: "Confirm import" }).click();
  await wizard.getByText("1 People record saved.", { exact: true }).waitFor();
}
