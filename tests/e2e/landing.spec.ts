import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the demo highlights evidence and shows none for a suggestion", async ({ page }) => {
  await page.goto("/");
  const highlighted = page.locator("figure mark");
  await expect(highlighted).toHaveText("customers need to see where their order is");
  await page.getByRole("button", { name: /pay in cash/ }).click();
  await expect(highlighted).toHaveText("pay in cash, so we can’t force card payments");
  await page.getByRole("button", { name: /Suggested by AI/ }).click();
  await expect(highlighted).toHaveCount(0);
  await expect(page.getByText("The client never said this")).toBeVisible();
});

test("the start box asks for the idea, then the email, and says what is missing", async ({
  page,
}) => {
  await page.goto("/");
  const first = page.getByRole("button", { name: "Start with this idea" });
  const noIdea = page.getByText("Tell us your idea first.");
  await expect(first).toBeDisabled();
  // Forced, because it reads as off and a visitor can still press it.
  await first.click({ force: true });
  await expect(noIdea).toBeVisible();
  await expect(page.locator("#idea")).toBeFocused();
  await page.locator("#idea").fill("Online booking for my clinic");
  await expect(noIdea).toHaveCount(0);
  await expect(first).toBeEnabled();
  await first.click();

  const email = page.getByLabel("Please enter your email");
  await expect(email).toBeFocused();
  const submit = page.getByRole("button", { name: "Email my link" });
  const badEmail = page.getByText("Enter an email address");
  const noConsent = page.getByText("Tick the box to agree");
  await expect(submit).toBeDisabled();
  await expect(badEmail).toHaveCount(0);
  await email.fill("ada@");
  await submit.click({ force: true });
  await expect(badEmail).toBeVisible();
  await expect(noConsent).toBeVisible();
  await expect(email).toBeFocused();
  await expect(email).toHaveValue("ada@");
  await expect(page.locator("#idea")).toHaveValue("Online booking for my clinic");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
  await email.fill("ada@example.com");
  await expect(badEmail).toHaveCount(0);
  await submit.click({ force: true });
  const consent = page.getByRole("checkbox", { name: /I agree/ });
  await expect(consent).toBeFocused();
  await consent.check();
  await expect(noConsent).toHaveCount(0);
  await expect(submit).toBeEnabled();
});

test("an idea typed before the page has finished loading still counts", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/*.js*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await page.locator("#idea").fill("An app");
  release();
  await expect(page.getByRole("button", { name: "Start with this idea" })).toBeEnabled();
  await expect(page.locator("#idea")).toHaveValue("An app");
});

test("the page uses three colors only", async ({ page }) => {
  await page.goto("/");
  await page.locator("#idea").fill("An app");
  await page.getByRole("button", { name: "Start with this idea" }).click();
  await page.getByRole("button", { name: "Email my link" }).click({ force: true });
  await expect(page.getByText("Enter an email address")).toBeVisible();
  const colors = await page.evaluate(() => {
    const found = new Set<string>();
    for (const el of document.querySelectorAll(".three-colors, .three-colors *")) {
      const style = getComputedStyle(el);
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (hasText) found.add(style.color);
      if (el instanceof SVGPathElement) found.add(style.fill);
      if (parseFloat(style.borderTopWidth)) found.add(style.borderTopColor);
      if (!style.backgroundColor.endsWith(", 0)")) found.add(style.backgroundColor);
    }
    return [...found].sort();
  });
  expect(colors).toEqual(["rgb(15, 61, 62)", "rgb(255, 210, 63)", "rgb(255, 255, 255)"]);
});

test("the first action is visible without scrolling on a short laptop screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Start with this idea" })).toBeInViewport({
    ratio: 1,
  });
  await page.locator("#idea").fill("An app");
  await page.getByRole("button", { name: "Start with this idea" }).click();
  await expect(page.getByRole("button", { name: "Email my link" })).toBeInViewport({ ratio: 1 });
});
