import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { asNewVisitor, inbox, linkIn, mailTo, newEmail, start } from "./helpers";

test.beforeEach(({ page }) => asNewVisitor(page));

test("a visitor starts discovery with one private link", async ({ page, browser }) => {
  const email = newEmail();
  const idea = "Online booking for my clinic.\nPatients <b>phone</b> all day.";
  await start(page, email, idea);
  await expect(page.getByRole("heading", { name: "Link sent to your inbox" })).toBeFocused();
  await expect(page.getByText(email)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const messages = await mailTo(email);
  expect(messages).toHaveLength(1);
  const mail = messages[0]!;
  expect(mail.From.Name).toBe("Discovery Studio");
  // The box must not carry a stranger's words into someone's inbox.
  expect(mail.Text + mail.HTML).not.toContain("clinic");
  const path = linkIn(mail);

  // Opening the link, as a mail scanner does, must not use it up.
  await page.goto(path);
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "What we’ll cover" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Continue" }).first().click();
  await expect(page.getByRole("heading", { name: "Name your project" })).toBeVisible();
  await expect(page.getByText("Patients <b>phone</b> all day.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Used link: fine for the person signed in, useless to anyone else.
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Name your project" })).toBeVisible();
  const stranger = await browser.newPage();
  await stranger.goto(path);
  await stranger.getByRole("button", { name: "Continue" }).first().click();
  await expect(stranger.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  // A new link goes to the owner's inbox, never to whoever holds the old one.
  await stranger.getByRole("button", { name: "Email me a new link" }).click();
  await expect(stranger.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(stranger.getByText(email)).toHaveCount(0);
  expect(await mailTo(email)).toHaveLength(2);
  await stranger.goto("/projects");
  await expect(stranger.getByRole("heading", { name: "Continue your project" })).toBeVisible();
  await stranger.close();
});

test("repeated requests stop, and nothing typed is lost", async ({ page }) => {
  const email = newEmail();
  for (let i = 0; i < 3; i++) {
    await start(page, email);
    await expect(page.getByRole("heading", { name: "Link sent to your inbox" })).toBeVisible();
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

test("buttons show that they are working, and a second click does nothing", async ({ page }) => {
  const email = newEmail();
  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await start(page, email);
  const sending = page.getByRole("button", { name: "Sending your link…" });
  await expect(sending).toHaveAttribute("aria-busy", "true");
  await expect(sending).toBeFocused();
  await sending.press("Enter");
  await expect(page.getByRole("heading", { name: "Link sent to your inbox" })).toBeVisible();
  expect(await mailTo(email)).toHaveLength(1);

  await page.goto(linkIn((await mailTo(email))[0]!));
  await page.getByRole("button", { name: "Continue" }).first().click();
  const opening = page.getByRole("button", { name: "Opening your project…" }).first();
  await expect(opening).toHaveAttribute("aria-busy", "true");
  await opening.press("Enter");
  await expect(page.getByRole("heading", { name: "Name your project" })).toBeVisible();
});
