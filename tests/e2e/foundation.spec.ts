import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const path of [
  "/",
  "/start/confirm?token=preview",
  "/start/confirm",
  "/start/confirm?start=00000000-0000-4000-8000-000000000000",
  "/start/confirm?start=00000000-0000-4000-8000-000000000000&token=preview",
  "/start/confirm?start=00000000-0000-4000-8000-000000000000&result=sent",
  "/sign-in",
  "/consent",
  "/privacy",
  "/refunds",
  "/contact",
  "/styleguide",
  "/no-such-page",
]) {
  test(`${path} is accessible, fits the screen and has no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));

    const response = await page.goto(path, { waitUntil: "networkidle" });
    expect(response?.status()).toBe(path === "/no-such-page" ? 404 : 200);

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    // The browser itself logs the 404 of the missing page.
    expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
  });
}

test("dialog closes with Escape and returns focus", async ({ page }) => {
  await page.goto("/styleguide");
  const opener = page.getByRole("button", { name: "Open dialog" });
  await opener.click();
  await expect(page.getByRole("dialog", { name: "Finish discovery now?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(opener).toBeFocused();
});

test("error message stays until dismissed", async ({ page }) => {
  await page.goto("/styleguide");
  await page.getByRole("button", { name: "Show error" }).click();
  await expect(page.getByText("Your answer wasn’t saved.")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss message" }).click();
  await expect(page.getByText("Your answer wasn’t saved.")).toBeHidden();
});

test("security headers are set", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
});
