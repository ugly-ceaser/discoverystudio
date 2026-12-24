import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { database, mailTo, newEmail, openedProject, openReview, payFor } from "./helpers";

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
const documents = async (email: string) =>
  (await mailTo(email)).filter(({ Subject }) => Subject === "Your product requirements document");

test("a client pays, downloads the PDF and gets it by email once", async ({ page }) => {
  test.setTimeout(90_000);
  const { email, project } = await openApproved(page);
  await expect(panel(page)).toContainText("₦11,200");
  await expect(download(page)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Paystack gets exactly what the page said.
  await button(page, "Pay $8 and get the PDF").click();
  await expect(page.getByRole("heading", { name: "Pay NGN 11200" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  // Changing their mind costs nothing, and the same payment is offered again.
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(button(page, "Pay $8 and get the PDF")).toBeVisible();
  await payFor(page);
  await expect(panel(page)).toContainText("You’ve paid for this version.");
  await expect(button(page, /^Pay/)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await expect.poll(async () => (await documents(email)).length).toBe(1);
  const [mail] = await documents(email);
  expect(mail!.Attachments.map(({ FileName }) => FileName)).toEqual(["clinic-booking-prd-v1.pdf"]);
  await expect.poll(async () => (await payments(project))[0]!.emailed_at).not.toBeNull();
  const [payment, ...others] = await payments(project);
  expect(others).toEqual([]);
  expect(payment).toMatchObject({ status: "paid", amount: 1_120_000, usd_cents: 800, live: false });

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
  await button(page, "Pay $8 and get the PDF").click();
  const payNow = await page.getByRole("link", { name: "Pay now" }).getAttribute("href");
  const { reference } = (await payments(project))[0]!;

  // A message from somebody else, or one that comes too early, unlocks nothing.
  expect((await announce(page, reference, "whsec_wrong")).status()).toBe(401);
  expect((await announce(page, reference)).status()).toBe(200);
  expect((await payments(project))[0]!.status).toBe("started");

  await page.request.get(new URL(`${payNow}?quiet`, page.url()).href);
  expect((await announce(page, reference)).status()).toBe(200);
  expect(await documents(email)).toHaveLength(1);
  await page.goto(home);
  await expect(download(page)).toBeVisible();
});

test("returning without paying unlocks nothing, and a late payment is found", async ({ page }) => {
  test.setTimeout(90_000);
  const { project } = await openApproved(page);
  await button(page, "Pay $8 and get the PDF").click();
  const payNow = await page.getByRole("link", { name: "Pay now" }).getAttribute("href");
  const checkout = page.url();
  await page.getByRole("link", { name: "Return without paying" }).click();
  await expect(panel(page)).toContainText("Paystack hasn’t told us about a payment yet.");
  await expect(download(page)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // A bank transfer that arrives a little later. They may press either button.
  await page.request.get(new URL(`${payNow}?quiet`, checkout).href);
  await button(page, "I’ve paid, check again").click();
  await expect(download(page)).toBeVisible();
  expect(await payments(project)).toHaveLength(1);
});

test("the wrong amount does not pay for a document", async ({ page }) => {
  test.setTimeout(90_000);
  const { email, project } = await openApproved(page);
  await button(page, "Pay $8 and get the PDF").click();
  await page.getByRole("link", { name: "Pay one naira" }).click();
  await expect(panel(page)).toContainText("Paystack hasn’t told us about a payment yet.");
  await expect(download(page)).toHaveCount(0);
  expect((await payments(project))[0]!.status).toBe("started");
  expect(await documents(email)).toHaveLength(0);
});
