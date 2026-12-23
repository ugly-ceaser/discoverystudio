import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Needs local Supabase (`npm run db:start`), whose test inbox catches the email.
const inbox = "http://127.0.0.1:55424/api/v1";

type Message = { ID: string; From: { Name: string }; Subject: string; Text: string; HTML: string };

async function mailTo(email: string): Promise<Message[]> {
  const query = encodeURIComponent(`to:"${email}"`);
  const { messages } = await (await fetch(`${inbox}/search?query=${query}`)).json();
  return Promise.all(
    messages.map(async (m: Message) => (await fetch(`${inbox}/message/${m.ID}`)).json()),
  );
}

async function start(page: Page, email: string, idea = "Online booking for my clinic") {
  await page.goto("/");
  await page.locator("#idea").fill(idea);
  await page.getByRole("button", { name: "Start with this idea" }).click();
  await page.locator("#start-email").fill(email);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Email my link" }).click();
}

const newEmail = () => `e2e-${randomUUID()}@example.com`;

// Each test acts as a different visitor, so repeated runs do not reach the limits.
test.beforeEach(({ page }) => page.setExtraHTTPHeaders({ "x-forwarded-for": randomUUID() }));

test("a visitor starts discovery with one private link", async ({ page, browser }) => {
  const email = newEmail();
  const idea = "Online booking for my clinic.\nPatients <b>phone</b> all day.";
  await start(page, email, idea);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
  await expect(page.getByText(email)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const messages = await mailTo(email);
  expect(messages).toHaveLength(1);
  const mail = messages[0]!;
  expect(mail.From.Name).toBe("Discovery Studio");
  // The box must not carry a stranger's words into someone's inbox.
  expect(mail.Text + mail.HTML).not.toContain("clinic");
  const link = new URL(mail.Text.match(/https?:\S+/)![0]);
  const path = link.pathname + link.search;

  // Opening the link, as a mail scanner does, must not use it up.
  await page.goto(path);
  await page.goto(path);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your email is confirmed" })).toBeVisible();
  await expect(page.getByText("Patients <b>phone</b> all day.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Used link: fine for the person signed in, useless to anyone else.
  await page.goto(path);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your email is confirmed" })).toBeVisible();
  const stranger = await browser.newPage();
  await stranger.goto(path);
  await stranger.getByRole("button", { name: "Continue" }).click();
  await expect(stranger.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await stranger.goto("/start/confirmed");
  await expect(stranger.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await stranger.close();
});

test("repeated requests stop, and nothing typed is lost", async ({ page }) => {
  const email = newEmail();
  for (let i = 0; i < 3; i++) {
    await start(page, email);
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  }
  await start(page, email);
  await expect(page.getByText("try again in an hour")).toBeVisible();
  await expect(page.locator("#start-email")).toHaveValue(email);
  expect(await mailTo(email)).toHaveLength(3);
});

test("a question reaches the team, with the visitor as the reply address", async ({ page }) => {
  const email = newEmail();
  await page.goto("/");
  await page.getByRole("link", { name: "Ask us a question" }).click();
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByLabel("Your name")).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Your question").fill("Can two people answer together?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByRole("heading", { name: "We’ve got your question" })).toBeFocused();

  const query = encodeURIComponent(`reply-to:"${email}"`);
  const { messages } = await (await fetch(`${inbox}/search?query=${query}`)).json();
  expect(messages).toHaveLength(1);
  expect(messages[0].To[0].Address).toBe(process.env.TEAM_EMAIL);
  // Visitors only hear from us if a person replies.
  expect(await mailTo(email)).toHaveLength(0);
});
