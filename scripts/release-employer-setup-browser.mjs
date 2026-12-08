import { checkHrImport } from "./release-hr-import-browser.mjs";
// The caller supplies a newly invited Lead in a blank disposable employer.
export async function completeEmployerSetup(page, app, email) {
  if (new URL(app).hostname !== "localhost" || !email.endsWith("@example.test")) {
    throw Error("Fictional local employer required");
  }
  await page.getByRole("checkbox").check();
  await page.getByRole("button", {name:"Accept Early Access Terms"}).click();
  await page.waitForURL(url => url.pathname.includes("/app"));
  await page.goto(app + "/levytate/app?module=Home");
  const wizard = page.getByTestId("blank-employer-home");
  const stage = key => wizard.getByTestId("setup-step-" + key);
  const finished = key => stage(key).getByText("Complete", {exact:true}).waitFor();
  await stage("organisation").click();
  const form = wizard.getByTestId("employer-organisation-form");
  for (const [label, value] of [["Employer name","Synthetic alpha"],["Primary contact","Synthetic lead"],
    ["Work contact email",email],["Sites","Hull office"],["Departments","Operations"]]) {
    await form.getByLabel(label, {exact:true}).fill(value);
  }
  await form.getByRole("button", {name:"Save organisation details"}).click();
  await finished("organisation");
  await stage("priorities").click();
  await wizard.locator('button[aria-pressed="false"]').first().click();
  await wizard.getByRole("button", {name:"Continue",exact:true}).click();
  await wizard.getByRole("button", {name:"Save priorities"}).click();
  await finished("priorities");
  await page.reload();
  await finished("organisation");
  await finished("priorities");

  for (const [key,label,name] of [["managers","Add line manager","Synthetic wizard manager"],["employees","Add employee","Synthetic wizard employee"]]) {
    await stage(key).click();
    await wizard.getByRole("button", {name:label,exact:true}).first().click();
    const dialog = page.getByRole("dialog");
    for (const [field,value] of [["Employee name",name],["Work email",key+"@example.test"],["Job title","Operations"],["Department","Operations"]]) {
      await dialog.getByLabel(field,{exact:true}).fill(value);
    }
    if (key === "employees") await dialog.getByLabel("Line manager",{exact:true}).selectOption({label:"Synthetic wizard manager"});
    await dialog.getByRole("button",{name:"Save employee"}).click();
    await finished(key);
  }
  await checkHrImport(page,wizard);
  for (const [key,label] of [["providers","Add to My Providers"],["programmes","Add to My Programmes"]]) {
    await stage(key).click();
    await wizard.getByRole("button",{name:label,exact:true}).first().click();
    await finished(key);
  }
  await wizard.getByText("6 of 6 essential steps complete").waitFor();
  await wizard.getByRole("button",{name:"Finish setup"}).click();
  await page.reload();
  await page.getByTestId("employer-setup-complete").waitFor();
}
