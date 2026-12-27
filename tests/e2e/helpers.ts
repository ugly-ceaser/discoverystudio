import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { bank } from "../../src/features/discovery/bank";

// Needs local Supabase (`npm run db:start`), whose test inbox catches the email.
export const inbox = "http://127.0.0.1:55424/api/v1";

type Message = {
  ID: string;
  From: { Name: string };
  Subject: string;
  Text: string;
  HTML: string;
  Attachments: { FileName: string }[];
};

/** Newest first. */
export async function mailTo(email: string): Promise<Message[]> {
  const query = encodeURIComponent(`to:"${email}"`);
  const { messages } = await (await fetch(`${inbox}/search?query=${query}`)).json();
  return Promise.all(
    messages.map(async (m: Message) => (await fetch(`${inbox}/message/${m.ID}`)).json()),
  );
}

export function linkIn(mail: Message) {
  const link = new URL(mail.Text.match(/https?:\S+/)![0]);
  return link.pathname + link.search;
}

export const newEmail = () => `e2e-${randomUUID()}@example.com`;

/** Each test acts as a different visitor, so repeated runs do not reach the limits. */
export const asNewVisitor = (page: Page) =>
  page.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() });

export async function start(page: Page, email: string, idea = "Online booking for my clinic") {
  await page.goto("/");
  await page.locator("#idea").fill(idea);
  await page.getByRole("button", { name: "Start with this idea" }).click();
  await page.locator("#start-email").fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Email my link" }).click();
}

export async function openNewestLink(page: Page, email: string) {
  await page.goto(linkIn((await mailTo(email))[0]!));
  await page.getByRole("button", { name: "Continue" }).first().click();
}

/** Starts discovery and opens the link, ending on the first setup step. */
export async function openProject(page: Page, email: string, idea?: string) {
  await start(page, email, idea);
  await expect(page.getByRole("heading", { name: "Link sent to your inbox" })).toBeVisible();
  await openNewestLink(page, email);
  await expect(page.getByRole("heading", { name: "Name your project" })).toBeVisible();
}

export async function requestSignIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email my sign-in link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
}

/** Goes through setup and stops before discovery. */
export async function finishSetup(page: Page, email: string, idea?: string) {
  await openProject(page, email, idea);
  const next = page.getByRole("button", { name: "Save and continue" });
  await page.getByLabel("Project name").fill("Clinic booking");
  await next.click();
  await page.getByLabel("A mobile app").check();
  await next.click();
  await expect(page.getByRole("heading", { name: "Tell us about you" })).toBeVisible();
  await next.click();
  await expect(page.getByRole("heading", { name: "Ready for your first question" })).toBeVisible();
}

/** From the project page to everything the client said. */
export async function openAnswers(page: Page) {
  await page.getByRole("link", { name: "Your answers and details" }).click();
  await expect(page.getByRole("heading", { name: "Your answers and details" })).toBeVisible();
}

export const database = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);

/** The project on screen, with its owner. */
export async function openedProject(page: Page) {
  const project = page.url().match(/projects\/([0-9a-f-]{36})/)![1]!;
  const { data } = await database().from("projects").select("owner_id").eq("id", project).single();
  return { project, user: data!.owner_id as string };
}

/** Puts a session on the old questions, as those started before the interview were. */
export async function startOldDiscovery(page: Page) {
  const { project, user } = await openedProject(page);
  const { data } = await database().rpc("advance_discovery", {
    p_project: project,
    p_user: user,
    p_version: 0,
    p_action: "start",
    p_next: bank[0],
    p_bank_version: 1,
  });
  expect(data).toBe("ok");
  await page.goto(`/projects/${project}/discovery`);
}

/** Answers the first questions, finishes early and opens the review. */
export async function openReview(page: Page, idea: string, answers: string[], email = newEmail()) {
  const button = (name: string) => page.getByRole("button", { name });
  await asNewVisitor(page);
  await finishSetup(page, email, idea);
  await button("Start discovery").click();
  const heading = page.getByRole("heading", { level: 1 });
  const box = page.getByRole("textbox", { name: "Something different, or more detail" });
  for (const words of answers) {
    const before = await heading.textContent();
    await box.fill(words);
    await button("Save and continue").click();
    await expect(heading).not.toHaveText(before!);
    await expect(box).toHaveValue("");
  }
  await button("Finish now").click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish now" }).click();
  await page.getByRole("link", { name: "Check what we understood" }).click();
  await expect(page.getByRole("heading", { name: "Did we understand you?" })).toBeVisible();
}

/**
 * Paystack's window, as its script expects it. The browser believes it is the real
 * address, so our own security rules are tested too.
 */
const checkout = `<!doctype html><html lang="en"><title>Checkout</title><h1></h1><p></p>
<button data-do="pay" data-say="success">Pay now</button>
<button data-do="pay" data-with="&amount=100" data-say="success">Pay one naira</button>
<button data-do="bank" data-with="&status=failed" data-say="close">Use a card that fails</button>
<button data-do="bank" data-with="&status=pending" data-say="close">Pay with a slow bank</button>
<button data-say="close">Close</button>
<script>
  let code;
  const say = (event, data = {}) => parent.postMessage({ event, data }, "*");
  addEventListener("message", async ({ data }) => {
    if (data.type !== "inline:url") return;
    code = data.params.accessCode;
    const payment = await (await fetch("/about/" + code)).json();
    document.querySelector("h1").textContent = "Pay " + payment.currency + " " + payment.amount / 100;
    document.querySelector("p").textContent = payment.email;
    say("loaded:transaction", { id: 1, accessCode: code });
  });
  for (const button of document.querySelectorAll("button"))
    button.onclick = async () => {
      const { do: what, with: more = "", say: event } = button.dataset;
      if (what) await fetch("/" + what + "/" + code + "?quiet" + more);
      say(event, { reference: code });
    };
  say("loaded:checkout");
</script></html>`;
const PAYSTACK = "https://checkout.paystack.com";

/** Presses Pay and returns Paystack's window. */
export async function openPayment(page: Page, dollars = "$8", naira = "11200") {
  await page.route(`${PAYSTACK}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url());
    if (pathname === "/popup") return route.fulfill({ contentType: "text/html", body: checkout });
    const reply = await fetch(`http://127.0.0.1:3102${pathname}${search}`);
    return route.fulfill({ status: reply.status, body: await reply.text() });
  });
  await page.getByRole("button", { name: `Pay ${dollars} and get the PDF` }).click();
  const popup = page.frameLocator('iframe[title="Pay with Paystack"]');
  await expect(popup.getByRole("heading", { name: `Pay NGN ${naira}` })).toBeVisible();
  return popup;
}

/**
 * Presses a button that closes Paystack's window. A slow machine can lose a click on a
 * window that only just opened, so it presses again, but only while the window is open.
 * What our page does once it is closed is for the test to check.
 */
export async function closeWith(page: Page, name: string) {
  const opened = page.locator('iframe[title="Pay with Paystack"]');
  await expect(async () => {
    if (await opened.isVisible())
      await opened.contentFrame().getByRole("button", { name }).click({ timeout: 2_000 });
    await expect(opened).toBeHidden({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

/** From an approved document to a paid one. */
export async function payFor(page: Page) {
  await openPayment(page);
  await closeWith(page, "Pay now");
  await expect(page.getByRole("link", { name: "Download the PDF" })).toBeVisible();
}

/** A second person, signed in with the link from their own inbox. */
export async function asAdmin(browser: Browser) {
  const email = `e2e-admin-${test.info().project.name}@example.com`;
  await database().from("sign_in_requests").delete().eq("email", email);
  const page = await (await browser.newContext(test.info().project.use)).newPage();
  await asNewVisitor(page);
  // Not how many there are: a full inbox drops an old one for each new one.
  const newest = async () => (await mailTo(email))[0]?.ID;
  const before = await newest();
  await requestSignIn(page, email);
  await expect.poll(newest).not.toBe(before);
  await page.goto(linkIn((await mailTo(email))[0]!));
  await page.getByRole("button", { name: "Continue" }).first().click();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  return page;
}

/** A client with an approved document that is not paid for. */
export async function openApproved(page: Page, idea = "Online booking [ai]") {
  const email = newEmail();
  await openReview(page, idea, ["We run a clinic"], email);
  await page.getByRole("button", { name: /^This is right/ }).click();
  await page.getByRole("button", { name: "Approve everything" }).click();
  await page.getByRole("link", { name: "Read your document" }).click();
  await page.getByRole("button", { name: "Approve this document" }).click();
  await expect(page.getByRole("complementary")).toContainText("You approved version 1");
  const { project } = await openedProject(page);
  return { email, project };
}
