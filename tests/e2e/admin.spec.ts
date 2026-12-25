import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  asNewVisitor,
  database,
  linkIn,
  mailTo,
  newEmail,
  openedProject,
  openReview,
  payFor,
  requestSignIn,
} from "./helpers";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const adminEmail = () => `e2e-admin-${test.info().project.name}@example.com`;
const check = async (page: Page) => {
  // Between two pages the title is gone for a moment. One that never comes still fails.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
};
/** No page may be wider than the window. */
const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

/** A second person, signed in with the link from their own inbox. */
async function asAdmin(browser: Browser) {
  const email = adminEmail();
  await database().from("sign_in_requests").delete().eq("email", email);
  const page = await (await browser.newContext(test.info().project.use)).newPage();
  await asNewVisitor(page);
  // Not how many there are: a full inbox drops an old one for each new one.
  const newest = async () => (await mailTo(email))[0]?.ID;
  const before = await newest();
  await requestSignIn(page, email);
  await expect.poll(newest).not.toBe(before);
  await page.goto(linkIn((await mailTo(email))[0]!));
  await button(page, "Continue").first().click();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  return page;
}

test("others get nothing of the dashboard", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/admin/overview");
  await expect(page).toHaveURL(/\/sign-in/);
  await openReview(page, "Online booking", ["We run a clinic"]);
  const { project } = await openedProject(page);
  await expect(page.getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
  for (const path of [
    "",
    "/overview",
    "/projects",
    `/projects/${project}`,
    `/projects/${project}/document?version=1`,
    "/clients",
    "/payments",
    "/messages",
    "/log",
    "/quality",
    "/quality/traces",
    "/quality/lab",
  ]) {
    // Everything that was sent, and not only what is on screen.
    const response = await page.request.get(`/admin${path}`);
    expect(response.status()).toBe(404);
    const sent = await response.text();
    expect(sent).toContain("Page not found");
    expect(sent).not.toContain("/admin/clients");
    expect(sent).not.toContain("@example.com");
    expect(sent).not.toContain("clinic");
  }
});

test("an admin follows a project, sends its PDF again and reopens it", async ({
  page: client,
  browser,
}) => {
  test.setTimeout(150_000);
  const email = newEmail();
  await openReview(client, "Online booking [ai]", ["We run a clinic"], email);
  await button(client, /^This is right/).click();
  await button(client, "Approve everything").click();
  await client.getByRole("link", { name: "Read your document" }).click();
  await button(client, "Approve this document").click();
  await payFor(client);
  const { project } = await openedProject(client);
  const documents = async () =>
    (await mailTo(email)).filter(({ Subject }) => Subject === "Your Product Blueprint");
  await expect.poll(async () => (await documents()).length).toBe(1);

  const page = await asAdmin(browser);
  await check(page);
  await fits(page);

  const menu = page.getByRole("navigation", { name: "Admin" });
  const search = page.getByRole("searchbox");
  const cell = (text: string) => page.getByText(text).locator("visible=true").first();
  await menu.getByRole("link", { name: "Projects", exact: true }).click();
  await search.fill(email);
  await page.getByLabel("Stage").selectOption("Paid");
  await button(page, "Search").click();
  await expect(page.getByText("1 to 1 of 1")).toBeVisible();
  expect((await page.getByLabel("Stage").boundingBox())!.width).toBeGreaterThan(150);
  await check(page);
  await fits(page);
  // Signs that mean something to a database are only signs here.
  await search.fill("%");
  await button(page, "Search").click();
  await expect(page.getByText("Nothing found")).toBeVisible();

  for (const [name, path] of [
    ["Clients", "clients"],
    ["Payments", "payments"],
  ] as const) {
    await menu.getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    await search.fill(email);
    await button(page, "Search").click();
    await expect(page).toHaveURL(new RegExp(`${path}\\?q=`));
    await expect(page.getByText("1 to 1 of 1")).toBeVisible();
    await check(page);
    await fits(page);
  }
  for (const name of ["Messages", "Admin log"]) {
    await menu.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    await check(page);
    await fits(page);
  }

  // How AI does, without anything the client wrote.
  await menu.getByRole("link", { name: "AI quality" }).click();
  await expect(page.getByRole("heading", { name: "Rules that must never break" })).toBeVisible();
  await check(page);
  await fits(page);
  await page.getByRole("link", { name: "Last 7 days" }).click();
  await expect(page).toHaveURL(/days=7/);
  const quality = page.getByRole("navigation", { name: "AI quality" });
  await quality.getByRole("link", { name: "Every piece of work" }).click();
  await expect(page.getByRole("heading", { name: "AI work", level: 1 })).toBeVisible();
  await check(page);
  await fits(page);
  const { data: work } = await database()
    .from("ai_traces")
    .select("id")
    .eq("project_id", project)
    .eq("kind", "turn")
    .limit(1)
    .single();
  await page.goto(`/admin/quality/traces/${work!.id}`);
  await expect(cell("Wrote down what was learned")).toBeVisible();
  await expect(page.getByText("All 9 rules held.")).toBeVisible();
  expect(await page.content()).not.toContain("We run a clinic");
  await check(page);
  await fits(page);
  await quality.getByRole("link", { name: "Test clients" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Client corrects themself" });
  await row.locator("summary").click();
  await row.getByLabel("What do you think of it?").selectOption("Missed something");
  await row.getByLabel("How bad is it?").selectOption("Small");
  const opinion = `It is too short ${email}`;
  await row.getByLabel("What is wrong?").fill(opinion);
  await check(page);
  await fits(page);
  await button(page, "Save my opinion").locator("visible=true").click();
  await expect(row.getByText(opinion)).toBeVisible();

  // Everything the client wrote is closed, whatever address the admin tries.
  await page.goto("/admin/projects?q=We+run+a+clinic");
  await expect(page.getByText("Nothing found")).toBeVisible();
  for (const path of ["", "?view=requirements", "?view=answers", "/document?version=1"]) {
    const sent = await (await page.request.get(`/admin/projects/${project}${path}`)).text();
    expect(sent).not.toContain("We run a clinic");
    expect(sent).not.toContain("Online booking");
  }
  await page.goto(`/admin/projects/${project}`);
  await expect(page.getByText("The client keeps their idea")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "About this project" })).toHaveCount(0);
  await expect(cell("Version 1, approved")).toBeVisible();
  await check(page);
  await fits(page);

  // The client opens it.
  await client.goto(`/projects/${project}`);
  await expect(client.getByRole("heading", { name: "Private to you" })).toBeVisible();
  await expect(client.getByRole("heading", { name: "When our team opened it" })).toHaveCount(0);
  await check(client);
  await button(client, "Let the team see this project").click();
  await expect(
    client.getByRole("heading", { name: "Our team can read this project" }),
  ).toBeVisible();
  await check(client);
  await fits(client);

  // Requirements beside the client's words, and no way to change either.
  await page.reload();
  await page.getByRole("link", { name: "Requirements" }).click();
  await expect(cell("Approved by the client")).toBeVisible();
  await expect(page.locator("mark", { hasText: "We run a clinic" }).first()).toBeVisible();
  await expect(page.getByRole("main").locator("form, input, textarea, button")).toHaveCount(0);
  await check(page);
  await fits(page);
  await page.getByRole("link", { name: "Questions and answers" }).click();
  await expect(page.locator("mark", { hasText: "We run a clinic" })).toBeVisible();
  await expect(page.getByRole("main").locator("form, input, textarea, button")).toHaveCount(0);
  await check(page);

  await page.getByRole("link", { name: "Documents, payments and AI" }).click();
  await expect(cell("Version 1, approved")).toBeVisible();
  await check(page);
  await fits(page);
  await page.getByRole("link", { name: /^Version 1, approved/ }).click();
  await expect(page.getByRole("heading", { name: "Clinic booking", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Back to the project" }).click();
  await expect(cell("Read the project")).toBeVisible();

  // The client sees that, and closes it again.
  await client.reload();
  await expect(client.getByRole("heading", { name: "When our team opened it" })).toBeVisible();
  await button(client, "Make it private again").click();
  await expect(client.getByRole("heading", { name: "Private to you" })).toBeVisible();
  expect((await page.request.get(`/admin/projects/${project}/document?version=1`)).status()).toBe(
    404,
  );
  await page.reload();
  await expect(page.getByText("The client keeps their idea")).toBeVisible();

  // The first email went out moments ago, so another one has to wait.
  const again = button(page, "Email again, version 1");
  await again.click();
  await expect(cell("It was sent a moment ago. Wait 2 minutes first.")).toBeVisible();
  expect(await documents()).toHaveLength(1);

  await page.getByLabel("Reason").fill("The client wants to add something");
  await button(page, "Allow 5 more questions").click();
  await expect(cell("The client wants to add something")).toBeVisible();
  const { data: session } = await database()
    .from("discovery_sessions")
    .select("state, max_questions")
    .eq("project_id", project)
    .single();
  expect(session).toEqual({ state: "review", max_questions: 25 });
  await menu.getByRole("link", { name: "Admin log" }).click();
  await expect(cell("The client wants to add something")).toBeVisible();

  // The client carries on, and what they paid for is still theirs.
  await client.goto(`/projects/${project}`);
  await button(client, "Answer more questions").click();
  await expect(
    client.getByRole("textbox", { name: "Something different, or more detail" }),
  ).toBeVisible();
  await client.goto(`/projects/${project}/document?version=1`);
  await expect(client.getByRole("link", { name: "Download the PDF" })).toBeVisible();
});
