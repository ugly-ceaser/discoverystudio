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

test("the start box asks for the idea, then the email, in one place", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start with this idea" }).click();
  await expect(page.getByText("Tell us a little about your product.")).toBeVisible();
  await expect(page.locator("#idea")).toBeFocused();
  await page.locator("#idea").fill("Online booking for my clinic");
  await page.getByRole("button", { name: "Start with this idea" }).click();
  const email = page.getByLabel("Please enter your email");
  await expect(email).toBeFocused();
  await email.fill("ada@");
  const submit = page.getByRole("button", { name: "Email my link" });
  await expect(submit).toBeDisabled();
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await expect(submit).toBeEnabled();
  await page.getByRole("button", { name: "Email my link" }).click();
  await expect(page.getByText("Enter an email address")).toBeVisible();
  await expect(email).toHaveValue("ada@");
  await expect(page.locator("#idea")).toHaveValue("Online booking for my clinic");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

test("the page uses three colors only", async ({ page }) => {
  await page.goto("/");
  await page.locator("#idea").fill("An app");
  await page.getByRole("button", { name: "Start with this idea" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Email my link" }).click();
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
