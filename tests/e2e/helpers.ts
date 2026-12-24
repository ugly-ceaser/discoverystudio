import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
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
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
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
  const box = page.getByRole("textbox", { name: "Something else, or more detail" });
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
/** From an approved document to a paid one. */
export async function payFor(page: Page) {
  await page.getByRole("button", { name: "Pay $8 and get the PDF" }).click();
  await page.getByRole("link", { name: "Pay now" }).click();
  await expect(page.getByRole("link", { name: "Download the PDF" })).toBeVisible();
}
