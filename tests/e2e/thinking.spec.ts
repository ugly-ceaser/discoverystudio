import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { asNewVisitor, finishSetup, newEmail } from "./helpers";

// [slow] makes the fake OpenAI take a few seconds, as the real one does.
test.beforeEach(async ({ page }) => {
  await asNewVisitor(page);
  await finishSetup(page, newEmail(), "Online booking for my clinic [ai] [slow]");
  await page.getByRole("button", { name: "Start discovery" }).click();
  // The idea is read first, and the first question comes from it.
  await expect(page.getByRole("heading", { name: "Reading your idea" })).toBeVisible();
  await expect(page.getByText("First option", { exact: true })).toBeVisible({ timeout: 10_000 });
});
const box = (page: Page) =>
  page.getByRole("textbox", { name: "Something different, or more detail" });
const status = (page: Page) => page.getByRole("heading", { name: "Reading your answer", level: 1 });

test("the client's words are highlighted while AI reads them", async ({ page }, info) => {
  await page.getByLabel("First option", { exact: true }).check();
  await box(page).fill("We run a clinic, and patients call us all day.");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(status(page)).toBeFocused();
  await expect(page.locator("mark").first()).toHaveText("We run a clinic,");
  await expect(page.locator("li").filter({ hasText: "First option" })).toBeVisible();
  await expect(box(page)).toBeHidden();
  await page.waitForTimeout(1_800);
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}.png` });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const next = page.getByRole("heading", { name: "AI question about definition.problem?" });
  await expect(next).toBeFocused({ timeout: 10_000 });
  await expect(box(page)).toHaveValue("");
});

test("a lost connection brings the answer back", async ({ page }) => {
  await page.route("**/discovery", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await new Promise((done) => setTimeout(done, 1_500));
    await route.abort();
  });
  await box(page).fill("Keep these words");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(status(page)).toBeVisible();
  await expect(page.getByText("We couldn’t save that.")).toBeVisible();
  await expect(box(page)).toHaveValue("Keep these words");
  await expect(page.getByRole("button", { name: "Save and continue" })).toBeFocused();
});

test("nothing moves for people who prefer less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await box(page).fill("We run a clinic");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(status(page)).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
