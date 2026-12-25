import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { asAdmin, closeWith, database, openApproved, openPayment } from "./helpers";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
/** On a computer and on a phone. */
async function check(page: Page, name: string) {
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: test.info().outputPath(`${name}-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
}

async function priceNow() {
  const { data } = await database()
    .from("prices")
    .select("usd_cents")
    .order("id", { ascending: false })
    .limit(1)
    .single();
  return data!.usd_cents as number;
}
/** Every other test expects 8 dollars, whatever happened here. */
async function backToEight() {
  const { error } = await database().rpc("admin_set_price", {
    p_admin: "00000000-0000-0000-0000-000000000000",
    p_email: "e2e-admin-price@example.com",
    p_from: await priceNow(),
    p_to: 800,
    p_reason: "Back to normal after a test",
  });
  expect(error).toBeNull();
}
test.beforeEach(backToEight);
test.afterEach(backToEight);

test("an admin changes the price for everybody at once", async ({ page: client, browser }) => {
  test.setTimeout(150_000);
  const { project } = await openApproved(client);
  await expect(button(client, "Pay $8 and get the PDF")).toBeVisible();

  const page = await asAdmin(browser);
  await page
    .getByRole("navigation", { name: "Admin" })
    .getByRole("link", { name: "Price", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Price", level: 1 })).toBeVisible();
  await expect(page.getByText("₦11,200 at today’s rate")).toBeVisible();
  const old = await page.context().newPage();
  await old.goto("/admin/price");

  // A slip of the finger changes nothing.
  const box = page.getByLabel("New price in dollars");
  for (const wrong of ["", "800", "9,50", "0.5"]) {
    await box.fill(wrong);
    await button(page, "Change the price").click();
    await expect(page.getByText(/^Write a price from \$1 to \$100/)).toBeVisible();
  }
  await expect(page.getByText("Write a reason.")).toBeVisible();
  await check(page, "problems");
  await box.fill("9.50");
  await page.getByLabel("Reason").fill("Paystack costs more");
  await button(page, "Change the price").click();
  await expect(
    page.getByRole("dialog", { name: "Change the price from $8 to $9.50?" }),
  ).toBeVisible();
  await check(page, "sure");
  await button(page, "Keep $8").click();
  expect(await priceNow()).toBe(800);

  await button(page, "Change the price").click();
  await button(page, "Yes, make it $9.50").click();
  await expect(page.getByText("Done. Clients now pay $9.50.")).toBeVisible();
  await expect(page.getByText("₦13,290 at today’s rate")).toBeVisible();
  const changed = "Changed the price from $8 to $9.50";
  await expect(page.getByText(changed).locator("visible=true").first()).toBeVisible();
  await check(page, "changed");
  await page.goto("/admin/log");
  await expect(page.getByText(changed).locator("visible=true").first()).toBeVisible();

  // A page that was open since before cannot undo it unseen.
  await old.getByLabel("New price in dollars").fill("7");
  await old.getByLabel("Reason").fill("I did not see the change");
  await button(old, "Change the price").click();
  await button(old, "Yes, make it $7").click();
  await expect(old.getByText("Somebody else changed the price just now.")).toBeVisible();
  expect(await priceNow()).toBe(950);

  // The website says so.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/");
  await expect(visitor.getByText("Your Product Blueprint for $9.50")).toBeVisible();
  await expect(
    visitor.getByRole("heading", { name: "$9.50 for each Product Blueprint" }),
  ).toBeVisible();
  expect(await visitor.content()).not.toContain("$8");
  await check(visitor, "home");
  await visitor.goto("/sign-in");
  await expect(visitor.getByText("$9.50 for each Product Blueprint")).toBeVisible();

  // Nobody pays an amount they did not see.
  await button(client, "Pay $8 and get the PDF").click();
  await expect(client.getByText("The price just changed.")).toBeVisible();
  await openPayment(client, "$9.50", "13290");
  await closeWith(client, "Pay now");
  await expect(client.getByRole("link", { name: "Download the PDF" })).toBeVisible();
  const { data } = await database()
    .from("payments")
    .select("status, usd_cents, amount")
    .eq("project_id", project);
  expect(data).toEqual([{ status: "paid", usd_cents: 950, amount: 1_329_000 }]);
});
