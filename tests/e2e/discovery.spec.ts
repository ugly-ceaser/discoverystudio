import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { bank } from "../../src/features/discovery/bank";
import {
  asNewVisitor,
  finishSetup,
  newEmail,
  openAnswers,
  openNewestLink,
  requestSignIn,
  startOldDiscovery,
} from "./helpers";

// Sessions that started with the first set of questions finish on them.

test.beforeEach(({ page }) => asNewVisitor(page));

const save = { name: "Save and continue" };

test("a client answers every question and corrects one", async ({ page }) => {
  test.setTimeout(60_000);
  await finishSetup(page, newEmail());
  await startOldDiscovery(page);
  await expect(page.getByRole("heading", { name: bank[0]!.text })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", save).click();
  await expect(page.getByText("Write an answer, or skip this question.")).toBeVisible();

  for (const [index, question] of bank.entries()) {
    const heading = page.getByRole("heading", { name: question.text });
    await expect(heading).toBeVisible();
    if (index > 0) await expect(heading).toBeFocused();
    if (question.options) await page.getByLabel(question.options[1]!).check();
    else await page.getByRole("textbox").fill(`Answer <b>${index}</b>`);
    await page.getByRole("button", save).click();
  }

  await expect(page.getByRole("heading", { name: "Your answers are in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Answer more questions" })).toHaveCount(0);
  await openAnswers(page);
  await expect(page.getByText("Answer <b>0</b>")).toBeVisible();
  await expect(page.getByText("Within 3 months")).toBeVisible();
  await page.getByRole("button", { name: "Change" }).first().click();
  await page.getByRole("textbox", { name: bank[0]!.text }).fill("Better words");
  await page.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByText("Better words")).toBeVisible();
  await expect(page.getByText("Your earlier words are kept too.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change" }).first()).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("skipping, pausing and finishing early lose nothing", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const email = newEmail();
  await finishSetup(page, email);
  await startOldDiscovery(page);
  await page.getByRole("textbox").fill("We run a clinic");
  await page.getByRole("button", save).click();
  await expect(page.getByRole("heading", { name: bank[1]!.text })).toBeFocused();

  // Half an answer survives a closed page.
  await page.getByRole("textbox").fill("Half an ans");
  await page.reload();
  await expect(page.getByRole("textbox")).toHaveValue("Half an ans");
  await page.getByRole("button", { name: "Skip this question" }).click();
  await expect(page.getByRole("heading", { name: bank[2]!.text })).toBeVisible();
  await page.getByRole("button", { name: "Skip this topic" }).click();
  await expect(page.getByRole("heading", { name: bank[4]!.text })).toBeVisible();
  await page.getByRole("button", { name: "Pause and leave" }).click();
  await expect(page.getByRole("heading", { name: "Discovery is paused" })).toBeVisible();
  await page.getByRole("button", { name: "Continue discovery" }).click();
  await expect(page.getByRole("heading", { name: bank[4]!.text })).toBeVisible();

  // Another device opens at the same question.
  const context = await browser.newContext();
  const phone = await context.newPage();
  await asNewVisitor(phone);
  await requestSignIn(phone, email);
  await openNewestLink(phone, email);
  await expect(phone.getByRole("heading", { name: bank[4]!.text })).toBeVisible();
  await phone.getByRole("textbox").fill("Answered on the phone");
  await phone.getByRole("button", save).click();
  await expect(phone.getByRole("heading", { name: bank[5]!.text })).toBeVisible();
  await context.close();

  // The first device is now out of date. It must not overwrite anything.
  await page.getByRole("textbox").fill("Answered on the laptop");
  await page.getByRole("button", save).click();
  await expect(page.getByText("This changed in another tab or on another device.")).toBeVisible();
  await expect(page.getByRole("heading", { name: bank[5]!.text })).toBeVisible();

  await page.getByRole("button", { name: "Finish now" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish now" }).click();
  await expect(page.getByRole("heading", { name: "Your answers are in" })).toBeVisible();
  await openAnswers(page);
  await expect(page.getByText("We run a clinic")).toBeVisible();
  await expect(page.getByText("Answered on the phone")).toBeVisible();
  await page.getByRole("link", { name: "Back to Clinic booking" }).click();
  await page.getByRole("button", { name: "Answer more questions" }).click();
  // The skipped topic is offered again.
  await expect(page.getByRole("heading", { name: bank[3]!.text })).toBeVisible();
});

test("a lost reply does not save an answer twice", async ({ page }) => {
  await finishSetup(page, newEmail());
  await startOldDiscovery(page);
  await page.getByRole("textbox").fill("Only once");
  let dropped = false;
  await page.route("**/discovery", async (route) => {
    if (route.request().method() !== "POST" || dropped) return route.continue();
    dropped = true;
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", save).click();
  await expect(page.getByText("We couldn’t save that.")).toBeVisible();
  await page.getByRole("button", save).click();
  await expect(page.getByRole("heading", { name: bank[1]!.text })).toBeVisible();
  await page.goto(page.url().replace("/discovery", "/answers"));
  await expect(page.getByText("Only once")).toHaveCount(1);
});

test("answers are private, and drafts leave with the client", async ({ page, browser }) => {
  await finishSetup(page, newEmail());
  await startOldDiscovery(page);
  await expect(page.getByRole("heading", { name: bank[0]!.text })).toBeVisible();
  const url = page.url();
  await page.getByRole("textbox").fill("Private draft");

  const context = await browser.newContext();
  const other = await context.newPage();
  await asNewVisitor(other);
  await finishSetup(other, newEmail());
  expect((await other.goto(url))?.status()).toBe(404);
  await context.close();

  await page.getByRole("button", { name: "Sign out" }).filter({ visible: true }).click();
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("Private draft");
});
