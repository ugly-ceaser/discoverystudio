import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  database,
  mailTo,
  newEmail,
  openedProject,
  openPayment,
  openReview,
  payFor,
} from "./helpers";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const panel = (page: Page) => page.getByRole("complementary");
const download = (page: Page) => page.getByRole("link", { name: "Download the PDF" });

async function openApproved(page: Page, idea = "Online booking [ai]") {
  const email = newEmail();
  await openReview(page, idea, ["We run a clinic"], email);
  await button(page, /^This is right/).click();
  await button(page, "Approve everything").click();
  await page.getByRole("link", { name: "Read your document" }).click();
  await button(page, "Approve this document").click();
  await expect(panel(page)).toContainText("You approved version 1");
  const { project } = await openedProject(page);
  return { email, project };
}
async function payments(project: string) {
  const { data } = await database()
    .from("payments")
    .select("reference, status, amount, usd_cents, live, emailed_at")
    .eq("project_id", project)
    .order("created_at");
  return data!;
}
/** The message Paystack sends about a payment. */
function announce(page: Page, reference: string, secret = "whsec_e2e") {
  const data = JSON.stringify({ event: "charge.success", data: { reference } });
  const signature = createHmac("sha512", secret).update(`17.${data}`).digest("hex");
  return page.request.post("/api/paystack", {
    data,
    headers: { "content-type": "application/json", "paystack-signature": `t=17,v1=k:${signature}` },
  });
}
/** The money arrives while our page knows nothing about it. */
const paidAtPaystack = (reference: string) => fetch(`http://127.0.0.1:3102/pay/${reference}?quiet`);
const documents = async (email: string) =>
  (await mailTo(email)).filter(({ Subject }) => Subject === "Your Product Blueprint");

test("a client pays, downloads the PDF and gets it by email once", async ({ page }) => {
  test.setTimeout(90_000);
  const { email, project } = await openApproved(page);
  await expect(panel(page)).toContainText("₦11,200");
  await expect(download(page)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const document = page.url();
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "Open Clinic booking" })).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toHaveCount(0);
  await page.goto(document);

  // Paystack gets exactly what the page said, and the client never leaves it.
  const address = page.url();
  const popup = await openPayment(page);
  await expect(popup.getByText(email)).toBeVisible();
  // The page behind cannot be used meanwhile.
  const blocked = () => page.locator("main").evaluate((main) => main.closest("[inert]") !== null);
  expect(await blocked()).toBe(true);
  // Changing their mind costs nothing, even halfway, and the same payment is offered again.
  const { reference } = (await payments(project))[0]!;
  await fetch(`http://127.0.0.1:3102/bank/${reference}?status=ongoing`);
  await popup.getByRole("button", { name: "Close" }).click();
  await expect(panel(page)).toContainText("You closed the payment window");
  await expect(button(page, "Pay $8 and get the PDF")).toBeEnabled();
  expect(await blocked()).toBe(false);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await payFor(page);
  expect(page.url()).toBe(address);
  await expect(page.getByText("Payment received. Your PDF is ready.")).toBeVisible();
  await expect(download(page)).toBeFocused();
  await expect(panel(page)).toContainText("You’ve paid for this version.");
  await expect(button(page, /^Pay/)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await expect.poll(async () => (await documents(email)).length).toBe(1);
  const [mail] = await documents(email);
  expect(mail!.Attachments.map(({ FileName }) => FileName)).toEqual([
    "clinic-booking-blueprint-v1.pdf",
  ]);
  await expect.poll(async () => (await payments(project))[0]!.emailed_at).not.toBeNull();
  const [payment, ...others] = await payments(project);
  expect(others).toEqual([]);
  expect(payment).toMatchObject({ status: "paid", amount: 1_120_000, usd_cents: 800, live: false });

  // The list of projects says so too, and gives the same file again.
  await page.goto("/projects");
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download PDF again" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("clinic-booking-blueprint-v1.pdf");
  await page.screenshot({ path: test.info().outputPath("list.png") });

  // Paystack repeats itself, and nothing happens twice.
  for (let time = 0; time < 2; time++)
    expect((await announce(page, payment!.reference)).status()).toBe(200);
  expect(await documents(email)).toHaveLength(1);
  expect(await payments(project)).toHaveLength(1);
});

test("a client who closes the page after paying still gets the document", async ({ page }) => {
  test.setTimeout(90_000);
  const { email, project } = await openApproved(page);
  const home = page.url();
  await openPayment(page);
  const { reference } = (await payments(project))[0]!;

  // A message from somebody else, or one that comes too early, unlocks nothing.
  expect((await announce(page, reference, "whsec_wrong")).status()).toBe(401);
  expect((await announce(page, reference)).status()).toBe(200);
  expect((await payments(project))[0]!.status).toBe("started");

  await paidAtPaystack(reference);
  await page.goto("about:blank");
  expect((await announce(page, reference)).status()).toBe(200);
  expect(await documents(email)).toHaveLength(1);
  await page.goto(home);
  await expect(download(page)).toBeVisible();
});

test("a payment that fails can be tried again, and a slow one is waited for", async ({ page }) => {
  test.setTimeout(90_000);
  const { project } = await openApproved(page);
  let popup = await openPayment(page);
  await popup.getByRole("button", { name: "Use a card that fails" }).click();
  await expect(panel(page)).toContainText("That payment didn’t go through.");
  await expect(download(page)).toHaveCount(0);

  popup = await openPayment(page);
  await popup.getByRole("button", { name: "Pay with a slow bank" }).click();
  await expect(panel(page)).toContainText("Your bank is still working on it.");
  await expect(button(page, "Checking your payment…")).toBeVisible();
  // Nobody can pay a second time while the first is on its way.
  await expect(button(page, /^Pay/)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // The page notices by itself when the bank is done.
  await paidAtPaystack((await payments(project)).at(-1)!.reference);
  await expect(download(page)).toBeVisible();
  expect((await payments(project)).map(({ status }) => status)).toEqual(["failed", "paid"]);
});

test("without the window, a client can pay on Paystack’s own page", async ({ page }) => {
  test.setTimeout(90_000);
  const { project } = await openApproved(page);
  await page.clock.install();
  await page.route("https://checkout.paystack.com/**", (route) => route.abort());
  await button(page, "Pay $8 and get the PDF").click();
  await expect(page.locator('iframe[title="Pay with Paystack"]')).toBeAttached();
  await page.clock.runFor(26_000);
  await expect(panel(page)).toContainText("The payment window didn’t open.");
  await page.getByRole("link", { name: "Go to Paystack’s page" }).click();
  await expect(page.getByRole("heading", { name: "Pay NGN 11200" })).toBeVisible();
  await page.getByRole("link", { name: "Return without paying" }).click();
  await expect(panel(page)).toContainText("Paystack hasn’t told us about a payment yet.");
  await expect(download(page)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // A bank transfer that arrives a little later.
  await paidAtPaystack((await payments(project))[0]!.reference);
  await button(page, "I’ve paid, check again").click();
  await expect(download(page)).toBeVisible();
  expect(await payments(project)).toHaveLength(1);
});

test("the wrong amount does not pay for a document", async ({ page }) => {
  test.setTimeout(90_000);
  const { email, project } = await openApproved(page);
  await (await openPayment(page)).getByRole("button", { name: "Pay one naira" }).click();
  await expect(panel(page)).toContainText("Paystack hasn’t told us about a payment yet.", {
    timeout: 40_000,
  });
  await expect(download(page)).toHaveCount(0);
  expect((await payments(project))[0]!.status).toBe("started");
  expect(await documents(email)).toHaveLength(0);
});
