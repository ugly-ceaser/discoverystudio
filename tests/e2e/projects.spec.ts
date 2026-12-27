import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  asNewVisitor,
  database,
  linkIn,
  mailTo,
  newEmail,
  openNewestLink,
  openProject,
  requestSignIn,
  start,
} from "./helpers";

test.beforeEach(({ page }) => asNewVisitor(page));

const next = { name: "Save and continue" };

test("a client leaves halfway and carries on from another device", async ({ page, browser }) => {
  const email = newEmail();
  await openProject(page, email, "Online booking for my clinic");
  await page.getByRole("button", next).click();
  await expect(page.getByLabel("Project name")).toBeFocused();
  await expect(page.getByText("Give your project a name")).toBeVisible();
  await page.getByLabel("Project name").fill("Clinic booking");
  await page.getByRole("button", next).click();
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Another device: no session, only the email address.
  const phoneContext = await browser.newContext();
  const phone = await phoneContext.newPage();
  await asNewVisitor(phone);
  await requestSignIn(phone, email);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations).toEqual([]);
  await openNewestLink(phone, email);
  await expect(phone.getByRole("heading", { name: "What are you building?" })).toBeVisible();
  await expect(phone.getByText("Online booking for my clinic")).toBeVisible();
  await phone.getByRole("button", next).click();
  await expect(phone.getByText("Choose the closest match.")).toBeVisible();
  await phone.getByLabel("A mobile app").check();
  await phone.getByRole("button", next).click();
  await expect(phone.getByRole("heading", { name: "Tell us about you" })).toBeVisible();

  // Going back keeps what was saved.
  await phone.getByRole("link", { name: "Back" }).click();
  await expect(phone.getByLabel("A mobile app")).toBeChecked();
  await phone.getByRole("button", next).click();
  await phone.getByLabel("Your role").fill("Founder");
  await phone.getByRole("button", next).click();
  await expect(phone.getByRole("heading", { name: "Ready for your first question" })).toBeVisible();
  // The title can arrive just after the page.
  await expect(phone).toHaveTitle(/./);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations).toEqual([]);
  await phone.getByRole("link", { name: "Project details" }).click();
  await expect(phone.getByText("Founder")).toBeVisible();
  expect((await new AxeBuilder({ page: phone }).analyze()).violations).toEqual([]);
  await phoneContext.close();

  // The first device is still signed in, sees the changes, and can edit.
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Clinic booking" })).toBeVisible();
  await page.getByRole("link", { name: "Project details" }).click();
  await page.getByRole("link", { name: "Edit project name" }).click();
  await page.getByLabel("Project name").fill("Clinic diary");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Clinic diary" })).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "Continue Clinic diary" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("a client is still signed in after the hourly session runs out", async ({ page, context }) => {
  await openProject(page, newEmail());
  const url = page.url();

  // Age the session, as if the client came back the next day.
  const all = await context.cookies();
  const parts = all
    .filter((c) => c.name.includes("-auth-token"))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  expect(parts.length).toBeGreaterThan(0);
  expect(parts.every((c) => c.httpOnly)).toBe(true);
  const raw = parts.map((c) => c.value).join("");
  const session = JSON.parse(Buffer.from(raw.replace("base64-", ""), "base64url").toString());
  const aged = `base64-${Buffer.from(JSON.stringify({ ...session, expires_at: 1 })).toString("base64url")}`;
  const size = Math.ceil(aged.length / parts.length);
  await context.addCookies(
    parts.map((c, i) => ({ ...c, value: aged.slice(i * size, (i + 1) * size) })),
  );

  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Name your project" })).toBeVisible();
  const renewed = (await context.cookies())
    .filter((c) => c.name.includes("-auth-token"))
    .map((c) => c.value)
    .join("");
  expect(renewed).not.toBe(aged);
  await page.getByLabel("Project name").fill("Still here");
  await page.getByRole("button", next).click();
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeVisible();
});

test("nobody can open or change another client's project", async ({ page, browser }) => {
  await openProject(page, newEmail());
  const url = page.url();
  const other = await browser.newPage();
  await asNewVisitor(other);
  await openProject(other, newEmail(), "A different idea");
  const response = await other.goto(url);
  expect(response?.status()).toBe(404);
  await other.goto("/projects");
  await expect(other.getByText("A different idea")).toBeVisible();
  await expect(other.getByText("Online booking")).toHaveCount(0);
  await other.close();
});

test("an idea survives when the first link was never opened", async ({ page }) => {
  const email = newEmail();
  await start(page, email, "Never opened the first link");
  await expect(page.getByRole("heading", { name: "Link sent to your inbox" })).toBeVisible();
  await requestSignIn(page, email);
  await openNewestLink(page, email);
  await expect(page.getByText("Never opened the first link")).toBeVisible();
});

test("signing in with an unknown address looks the same but sends nothing", async ({ page }) => {
  const email = newEmail();
  await requestSignIn(page, email);
  expect(await mailTo(email)).toHaveLength(0);
});

test("signing out closes the project on that device", async ({ page }) => {
  await openProject(page, newEmail());
  const url = page.url();
  await page.getByRole("button", { name: "Sign out" }).filter({ visible: true }).click();
  await expect(page).toHaveURL("/");
  // Whoever comes next is greeted like anybody else.
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Continue your project" })).toBeVisible();
});

test("pages know new, signed-in and returning visitors apart", async ({ page }) => {
  const email = newEmail();
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "New here?" })).toBeVisible();
  await openProject(page, email);
  await page.getByLabel("Project name").fill("Clinic booking");
  await page.getByRole("button", next).click();
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeVisible();

  // Signed in: the home page offers the next step, and still takes new ideas.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByText("Clinic booking is saved.")).toBeVisible();
  await expect(page.getByLabel("Have another idea?")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeVisible();

  // Their session ended by itself: greeted, but nothing private is shown.
  await page.context().clearCookies({ name: /^sb-/ });
  await page.goto("/");
  await expect(page.getByText("Clinic booking")).toHaveCount(0);
  await page.getByRole("link", { name: "Continue your project" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByRole("heading", { name: "New here?" })).toHaveCount(0);

  // A sign-in link skips the introduction they have already read.
  await requestSignIn(page, email);
  await page.goto(linkIn((await mailTo(email))[0]!));
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we’ll cover" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("an incomplete link still gets a client back in", async ({ page, browser }) => {
  const email = newEmail();
  await openProject(page, email);
  const context = await browser.newContext();
  const other = await context.newPage();
  await asNewVisitor(other);
  await other.goto("/start/confirm");
  await expect(other.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
  await other.getByLabel("Email").fill(email);
  await other.getByRole("button", { name: "Email my sign-in link" }).click();
  await expect(other.getByRole("heading", { name: "Check your email" })).toBeFocused();
  await openNewestLink(other, email);
  await expect(other.getByRole("heading", { name: "Name your project" })).toBeVisible();
  await context.close();
});

test("a signed-in client starts another idea without leaving or using email", async ({ page }) => {
  const email = newEmail();
  await openProject(page, email, "Online booking for my clinic");
  const first = page.url();
  await page.goto("/projects");
  await page.getByRole("link", { name: "Start another idea" }).click();
  await expect(page.getByRole("heading", { name: "Start another idea" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", next).click();
  await expect(page.getByLabel("Project name")).toBeFocused();
  await page.getByLabel("Project name").fill("Farm shop");
  await page.getByRole("button", next).click();
  await expect(page.getByLabel("What do you want to build?")).toBeFocused();
  await page.getByLabel("What do you want to build?").fill("An app to sell my vegetables");
  await page.getByRole("button", next).click();
  await expect(page.getByText("Tick the box to agree before you go on.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", next).click();

  // Straight on to the second step of the new project, with their own words.
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeVisible();
  await expect(page.getByText("An app to sell my vegetables")).toBeVisible();
  expect(page.url()).not.toBe(first);
  expect(await mailTo(email)).toHaveLength(1);
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "Continue Farm shop" })).toBeVisible();
  await expect(page.getByText("Online booking for my clinic")).toBeVisible();
});

test("starting another idea needs an account", async ({ page }) => {
  await page.goto("/projects/new");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("a client deletes one idea and keeps the other", async ({ page }) => {
  const email = newEmail();
  await openProject(page, email, "An idea to delete");
  const url = page.url();
  await page.getByLabel("Project name").fill("Old shop");
  await page.getByRole("button", next).click();
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeVisible();
  await page.goto("/projects/new");
  await page.getByLabel("Project name").fill("New shop");
  await page.getByLabel("What do you want to build?").fill("An idea to keep");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", next).click();
  await expect(page.getByRole("heading", { name: "What are you building?" })).toBeVisible();

  await page.goto("/projects");
  const remove = page.getByRole("button", { name: "Delete Old shop" });
  await remove.click();
  const dialog = page.getByRole("dialog", { name: "Delete this project?" });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(page.getByText("An idea to delete")).toBeVisible();
  await remove.click();
  await dialog.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByText("Old shop is deleted.")).toBeVisible();
  await expect(page.getByText("An idea to delete")).toHaveCount(0);
  await expect(page.getByText("An idea to keep")).toBeVisible();
  expect((await page.goto(url))?.status()).toBe(404);
  const { data } = await database().from("discovery_starts").select("idea").eq("email", email);
  expect(data).toEqual([{ idea: "An idea to keep" }]);
});

test("only our own schedule can start the clean-up", async ({ request }) => {
  expect((await request.get("/api/cleanup")).status()).toBe(401);
  const wrong = { authorization: "Bearer wrong" };
  expect((await request.get("/api/cleanup", { headers: wrong })).status()).toBe(401);
  const right = { authorization: "Bearer e2e-cron" };
  const response = await request.get("/api/cleanup", { headers: right });
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ failed: 0 });
});

test("the policy pages lead back to the projects of whoever is signed in", async ({ page }) => {
  const menu = page.getByRole("navigation", { name: "Main" });
  await page.goto("/privacy");
  await expect(menu.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Your projects" })).toHaveCount(0);
  await openProject(page, newEmail(), "Online booking for my clinic");
  for (const path of ["/privacy", "/refunds", "/consent", "/contact"]) {
    await page.goto(path);
    await expect(menu.getByRole("link", { name: "Your projects" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Admin" })).toHaveCount(0);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await menu.getByRole("link", { name: "Your projects" }).click();
  await expect(page.getByText("Online booking for my clinic")).toBeVisible();
});
