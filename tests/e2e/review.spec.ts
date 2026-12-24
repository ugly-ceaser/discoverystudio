import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { asNewVisitor, database, finishSetup, newEmail, openedProject } from "./helpers";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const topic = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const approval = (page: Page) => page.getByRole("complementary");

/** Answers the first questions, finishes early and opens the review. */
async function openReview(page: Page, idea: string, answers: string[]) {
  await asNewVisitor(page);
  await finishSetup(page, newEmail(), idea);
  await button(page, "Start discovery").click();
  const heading = page.getByRole("heading", { level: 1 });
  const box = page.getByRole("textbox", { name: "Something else, or more detail" });
  for (const words of answers) {
    const before = await heading.textContent();
    await box.fill(words);
    await button(page, "Save and continue").click();
    await expect(heading).not.toHaveText(before!);
    await expect(box).toHaveValue("");
  }
  await button(page, "Finish now").click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish now" }).click();
  await page.getByRole("link", { name: "Check what we understood" }).click();
  await expect(page.getByRole("heading", { name: "Did we understand you?" })).toBeVisible();
}
async function expectAccessible(page: Page) {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
}
async function confirmed(project: string) {
  const { data } = await database()
    .from("findings")
    .select("statement, version, approved_by")
    .eq("project_id", project)
    .eq("classification", "CLIENT_CONFIRMED")
    .eq("outdated", false)
    .order("created_at");
  return data!;
}

test("a client corrects, approves by topic and then approves the whole", async ({ page }) => {
  test.setTimeout(60_000);
  await openReview(page, "Online booking [ai]", ["We run a clinic", "Phones ring all day"]);
  const { project, user } = await openedProject(page);
  const business = topic(page, "Business overview");
  await expect(business).toContainText("Understood: We run a clinic");
  await expect(business.locator("mark").first()).toHaveText("We run a clinic");
  await expect(approval(page)).toContainText("Approve each topic first");
  await expect(button(page, "Approve everything")).toHaveCount(0);
  await expectAccessible(page);

  // Cancel changes nothing and gives the keyboard back.
  const change = business.getByRole("button", { name: "Change" }).first();
  await change.click();
  await expect(business.getByRole("textbox")).toBeFocused();
  await expect(business.getByRole("textbox")).toHaveValue("Understood: We run a clinic");
  await business.getByRole("button", { name: "Cancel" }).click();
  await expect(change).toBeFocused();

  await change.click();
  await business.getByRole("textbox").fill(" ");
  await business.getByRole("button", { name: "Save my words" }).click();
  await expect(business.getByText("Write what it should say.")).toBeVisible();
  await business.getByRole("textbox").fill("We run two dental clinics");
  await business.getByRole("button", { name: "Save my words" }).click();
  await expect(business).toContainText("We run two dental clinics");
  await expect(business).toContainText("Your own wording, from this review.");
  await expect(business).not.toContainText("Understood: We run a clinic");
  expect(await confirmed(project)).toEqual([]);

  await business.getByRole("button", { name: /^This is right/ }).click();
  await expect(business.getByText("Approved", { exact: true })).toBeVisible();
  expect(await confirmed(project)).toEqual([
    { statement: "Understood: Phones ring all day", version: 1, approved_by: user },
    { statement: "We run two dental clinics", version: 2, approved_by: user },
  ]);

  await button(page, "Approve everything").click();
  await expect(page.getByRole("heading", { name: "What you approved" })).toBeVisible();
  await expect(approval(page)).toContainText("You approved this on");
  await expectAccessible(page);
  await page.goto(`/projects/${project}`);
  await expect(
    page.getByRole("heading", { name: "You approved what we understood" }),
  ).toBeVisible();

  // A later change needs approval again, and the first one stays on record.
  await page.getByRole("link", { name: "See what you approved" }).click();
  await business.getByRole("button", { name: "Change" }).first().click();
  await business.getByRole("button", { name: "Remove this line" }).click();
  await expect(page.getByRole("heading", { name: "Did we understand you?" })).toBeVisible();
  await button(page, "Approve everything").click();
  await expect(page.getByRole("heading", { name: "What you approved" })).toBeVisible();
  const { data } = await database()
    .from("discovery_approvals")
    .select("version, approved_by, findings")
    .eq("project_id", project)
    .order("version");
  expect(data!.map(({ version, findings }) => [version, findings.length])).toEqual([
    [1, 2],
    [2, 1],
  ]);
});

test("a contradiction shows both sides, and unclear points can stay open", async ({ page }) => {
  test.setTimeout(60_000);
  await openReview(page, "Online booking [ai]", ["It is free for all", "It is paid monthly"]);
  const business = topic(page, "Business overview");
  const clash = business.getByRole("listitem").filter({ hasText: "Is it free, or paid?" });
  await expect(clash.locator("mark")).toHaveText(["It is free for all", "It is paid monthly"]);
  await expect(topic(page, "Goals and objectives")).toContainText("Not discussed.");
  await expectAccessible(page);
  await clash.getByRole("button", { name: "Settle this" }).click();
  await clash.getByRole("textbox").fill("Free for patients, paid by clinics");
  await clash.getByRole("button", { name: "Save my words" }).click();
  await expect(business).toContainText("Free for patients, paid by clinics");
  await expect(clash).toHaveCount(0);
  await business.getByRole("button", { name: /^This is right/ }).click();
  await expect(approval(page)).toContainText("goes into your document as an open question");
  await expect(button(page, "Approve everything")).toBeVisible();
});

test("without AI, the client approves their own answers word for word", async ({ page }) => {
  test.setTimeout(60_000);
  await openReview(page, "Online booking", ["We run a clinic"]);
  const business = topic(page, "Business overview");
  await expect(business).toContainText("Your answer to:");
  await expect(business.locator("mark")).toHaveText("We run a clinic");
  // Something that was never discussed.
  const goals = topic(page, "Goals and objectives");
  await goals.getByRole("button", { name: "Add this" }).first().click();
  await goals.getByRole("textbox").fill("Fewer missed visits");
  await goals.getByRole("button", { name: "Save my words" }).click();
  await expect(goals.getByRole("button", { name: /^This is right/ })).toBeVisible();
  await expect(goals).toContainText("Fewer missed visits");
});

test("a page that shows old lines cannot approve them", async ({ page, context }) => {
  test.setTimeout(60_000);
  await openReview(page, "Online booking [ai]", ["We run a clinic"]);
  const { project } = await openedProject(page);
  const old = await context.newPage();
  await old.goto(page.url());
  const change = topic(page, "Business overview").getByRole("button", { name: "Change" });
  await change.click();
  await page.getByRole("textbox").fill("We run a hospital");
  await button(page, "Save my words").click();
  await expect(page.getByText("We run a hospital")).toBeVisible();
  await button(old, /^This is right/).click();
  await expect(old.getByText("This changed in another tab")).toBeVisible();
  await expect(old.getByText("We run a hospital")).toBeVisible();
  expect(await confirmed(project)).toEqual([]);
});

test("the client reads the document, approves it, and keeps every version", async ({ page }) => {
  test.setTimeout(90_000);
  await openReview(page, "Online booking [ai]", ["We run a clinic", "It is a vague hope"]);
  const { project, user } = await openedProject(page);
  // Not before the first approval.
  await page.goto(`/projects/${project}/document`);
  await expect(page.getByRole("heading", { name: "Did we understand you?" })).toBeVisible();
  await button(page, /^This is right/).click();
  await button(page, "Approve everything").click();
  await page.getByRole("link", { name: "Read your document" }).click();

  const sheet = page.getByRole("article");
  await expect(sheet.getByRole("heading", { level: 1 })).toHaveText("Clinic booking");
  await expect(sheet).toContainText("Waiting for your approval");
  const business = sheet.getByRole("region", { name: "4. Product overview" });
  await expect(business).toContainText("Understood: We run a clinic");
  await expect(business.locator("mark").last()).toHaveText("We run a clinic");
  // What is unclear is an open question, never a requirement.
  await expect(business).not.toContainText("vague hope");
  await expect(
    sheet.getByRole("region", { name: "37. Assumptions and unresolved questions" }),
  ).toContainText("vague hope");
  await business.getByRole("link", { name: "Answer 1" }).click();
  await expect(page.locator("#answer-1")).toBeInViewport();
  await expectAccessible(page);

  await button(page, "Approve this document").click();
  await expect(sheet).toContainText("Approved 2");
  await expect(approval(page)).toContainText("You approved version 1");
  await expect(button(page, "Approve this document")).toHaveCount(0);
  const waiting = page.waitForEvent("download");
  await page.getByRole("link", { name: /^Download the PDF/ }).click();
  const file = await waiting;
  expect(file.suggestedFilename()).toBe("clinic-booking-prd-v1.pdf");
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(10_000);

  // A later change needs both approvals again. The first version stays as it was.
  await page.getByRole("link", { name: "Change something" }).click();
  await topic(page, "Business overview").getByRole("button", { name: "Change" }).click();
  await page.getByRole("textbox").fill("We run a hospital");
  await button(page, "Save my words").click();
  await expect(page.getByText("We run a hospital")).toBeVisible();
  await page.goto(`/projects/${project}/document`);
  await expect(page.getByRole("heading", { name: "Did we understand you?" })).toBeVisible();
  await button(page, /^This is right/).click();
  await button(page, "Approve everything").click();
  await page.getByRole("link", { name: "Read your document" }).click();
  await expect(sheet).toContainText("We run a hospital");
  await expect(approval(page)).toContainText("It changed since you last approved it.");
  await button(page, "Approve this document").click();
  await expect(approval(page)).toContainText("You approved version 2");
  await page.getByRole("link", { name: /^Version 1,/ }).click();
  await expect(sheet).toContainText("Understood: We run a clinic");
  await expect(sheet).not.toContainText("hospital");
  await expect(approval(page)).toContainText("Your project has changed since.");
  await expectAccessible(page);

  const { data } = await database()
    .from("documents")
    .select("version, approved_by")
    .eq("project_id", project)
    .order("version");
  expect(data).toEqual([
    { version: 1, approved_by: user },
    { version: 2, approved_by: user },
  ]);
  await page.goto(`/projects/${project}/document?version=9`);
  await expect(page.getByRole("article")).toHaveCount(0);
  // The project page leads to the newest version, and from there to the earlier one.
  await page.goto(`/projects/${project}`);
  await page.getByRole("link", { name: /^Approved document,/ }).click();
  await expect(sheet).toContainText("We run a hospital");
  await expect(page.getByRole("link", { name: /^Version 1,/ })).toBeVisible();
});

test("a client decides which suggestions go into the document", async ({ page }) => {
  test.setTimeout(90_000);
  await openReview(page, "Online booking [ai]", ["We run a clinic"]);
  const { project } = await openedProject(page);
  // Suggestions follow from approved lines, so the approval comes first.
  await page.goto(`/projects/${project}/suggestions`);
  await expect(page.getByRole("heading", { name: "Did we understand you?" })).toBeVisible();
  await button(page, /^This is right/).click();
  await button(page, "Approve everything").click();
  await page.getByRole("link", { name: "See our suggestions" }).click();
  await expect(page.getByRole("heading", { name: "What we’d suggest" })).toBeVisible();
  await expectAccessible(page);

  const what = topic(page, "What people will be able to do");
  const [summary, scope] = [what.getByRole("listitem").nth(0), what.getByRole("listitem").nth(1)];
  await expect(summary).toContainText("This is what summary means for you.");
  await summary.getByRole("button", { name: "Change it" }).click();
  await expect(summary.getByRole("textbox")).toBeFocused();
  await summary.getByRole("textbox").fill(" ");
  await summary.getByRole("button", { name: "Include my version" }).click();
  await expect(summary.getByText("Write what it should say.")).toBeVisible();
  await summary.getByRole("textbox").fill("Our own short summary");
  await summary.getByRole("button", { name: "Include my version" }).click();
  await expect(summary.getByText("Included", { exact: true })).toBeVisible();
  await expect(summary).toContainText("Our own short summary");
  await scope.getByRole("button", { name: "Leave it out" }).click();
  await expect(scope.getByText("Left out", { exact: true })).toBeVisible();
  const safe = topic(page, "Keeping it safe and running");
  await safe.getByRole("button", { name: /^Include the rest of these/ }).click();
  await expect(safe.getByText("Included", { exact: true })).toHaveCount(2);
  await expectAccessible(page);

  await page.getByRole("link", { name: "Read your document" }).click();
  const sheet = page.getByRole("article");
  const section = (name: string) => sheet.getByRole("region", { name });
  await expect(section("3. Executive summary")).toContainText("Our own short summary");
  await expect(section("3. Executive summary")).toContainText(
    "Suggested by us, reworded and accepted by the client",
  );
  await expect(section("28. Security and privacy")).toContainText("Suggested for security");
  await expect(section("28. Security and privacy")).toContainText(
    "Suggested by us, accepted by the client",
  );
  // Yellow stays for the client's own words.
  await expect(section("28. Security and privacy").locator("mark")).toHaveCount(0);
  await expect(sheet).not.toContainText("Suggested for scope");
  // Nobody decided on these, so they are questions and not requirements.
  await expect(sheet).not.toContainText("Suggested for acceptance");
  await expect(section("37. Assumptions and unresolved questions")).toContainText(
    "About Acceptance criteria",
  );
  await expect(approval(page)).toContainText("You haven’t decided on all of our suggestions.");
  await expectAccessible(page);
  await button(page, "Approve this document").click();
  await expect(approval(page)).toContainText("You approved version 1");

  // Another decision makes a new version to approve.
  await page.getByRole("link", { name: "Change what you decided on our suggestions" }).click();
  await scope.getByRole("button", { name: "Include it after all" }).click();
  await expect(scope.getByText("Included", { exact: true })).toBeVisible();
  await page.goto(`/projects/${project}/document`);
  await expect(approval(page)).toContainText("It changed since you last approved it.");
  await expect(section("10. Product scope")).toContainText("Suggested for scope");
});

test("without AI, the client can go on without suggestions", async ({ page }) => {
  test.setTimeout(60_000);
  await openReview(page, "Online booking", ["We run a clinic"]);
  await button(page, /^This is right/).click();
  await button(page, "Approve everything").click();
  await page.getByRole("link", { name: "See our suggestions" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Go to your document without them" }).click();
  await expect(
    page.getByRole("region", { name: "37. Assumptions and unresolved questions" }),
  ).toContainText("Not worked out yet");
});

test("nobody else can open a document", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await openReview(page, "Online booking [ai]", ["We run a clinic"]);
  await button(page, /^This is right/).click();
  await button(page, "Approve everything").click();
  await page.getByRole("link", { name: "Read your document" }).click();
  await expect(page.getByRole("article")).toBeVisible();
  const pdf = `${page.url()}/pdf?version=1`;
  // There is no PDF of a document that nobody approved.
  expect((await page.request.get(pdf)).status()).toBe(404);
  await button(page, "Approve this document").click();
  await expect(approval(page)).toContainText("You approved version 1");
  expect((await page.request.get(pdf)).status()).toBe(200);
  for (const version of ["2", "0", "x", ""])
    expect((await page.request.get(pdf.replace("=1", `=${version}`))).status()).toBe(404);
  const other = await (await browser.newContext()).newPage();
  await asNewVisitor(other);
  await finishSetup(other, newEmail());
  await other.goto(page.url());
  await expect(other.getByRole("article")).toHaveCount(0);
  await expect(other.getByText("We run a clinic")).toHaveCount(0);
  expect((await other.request.get(pdf)).status()).toBe(404);
  await other.goto(page.url().replace("/document", "/suggestions"));
  await expect(other.getByRole("heading", { name: /suggest/ })).toHaveCount(0);
  const visitor = await browser.newContext();
  expect((await visitor.request.get(pdf)).headers()["content-type"]).not.toContain("pdf");
});
