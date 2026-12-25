import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  asNewVisitor,
  database,
  finishSetup,
  newEmail,
  openAnswers,
  openedProject,
} from "./helpers";

// OpenAI is replaced by fake-openai.mjs, which answers projects with [ai] in the idea.
test.beforeEach(async ({ page }) => {
  await asNewVisitor(page);
  await finishSetup(page, newEmail(), "Online booking for my clinic [ai]");
  await page.getByRole("button", { name: "Start discovery" }).click();
  await expect(
    // Written from the idea, not the prepared one.
    page.getByRole("heading", { name: "First question about: Online booking for my clinic" }),
  ).toBeVisible();
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const about = (page: Page, item: string) =>
  page.getByRole("heading", { name: `AI question about ${item}?`, level: 1 });
async function answer(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Something different, or more detail" }).fill(text);
  await button(page, "Save and continue").click();
}
async function findings(project: string) {
  const { data } = await database()
    .from("findings")
    .select("item, classification, statement, outdated, finding_evidence(kind, quote)")
    .eq("project_id", project)
    .order("created_at");
  return data!;
}

test("AI asks the next question, explained, and keeps its reading provisional", async ({
  page,
}) => {
  const { project } = await openedProject(page);
  const draft = page.getByRole("complementary", { name: /Your document/ });
  await expect(draft.locator("mark")).toHaveText("Online booking for my clinic [ai]");
  await answer(page, "We run a clinic");
  await expect(about(page, "definition.problem")).toBeVisible();
  // The answer is in the document, and the topic is in view with the new question.
  await expect(draft).toContainText("Understood: We run a clinic");
  await expect(draft.locator("mark")).toHaveText("We run a clinic");
  await expect(about(page, "definition.problem")).toBeInViewport();
  await expect(page.getByRole("region", { name: "Topic" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("This is what it means. This is why it helps.")).toBeVisible();
  await expect(page.getByText("Second option explained.")).toBeVisible();

  // One choice at a time, and it can be taken back.
  await page.getByRole("radio", { name: "First option" }).check();
  await page.getByRole("radio", { name: "Second option" }).check();
  await expect(page.locator("[name=chosen]:checked")).toHaveCount(1);
  await button(page, "Clear my choice").click();
  await expect(page.locator("[name=chosen]:checked")).toHaveCount(0);
  await expect(button(page, "Clear my choice")).toBeHidden();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("radio", { name: "Second option" }).check();
  await button(page, "Save and continue").click();
  await expect(about(page, "definition.audience")).toBeVisible();
  // Only words the client wrote are highlighted.
  await expect(draft).toContainText("You chose: Second option");
  await expect(draft.locator("mark")).toHaveCount(0);
  await expect(draft).toContainText("Already there");
  // The quote that nobody wrote is gone.
  expect(await findings(project)).toMatchObject([
    {
      classification: "INFERRED",
      finding_evidence: [{ kind: "written", quote: "We run a clinic" }],
    },
    {
      classification: "INFERRED",
      finding_evidence: [{ kind: "chosen", quote: "Second option" }],
    },
  ]);
  const { data: calls } = await database()
    .from("ai_calls")
    .select("model, purpose, prompt_version, input_tokens, cached_tokens, cost_usd, response_id")
    .eq("project_id", project);
  expect(calls).toHaveLength(6);
  // Two calls wrote the first question, before there was a response.
  expect(calls!.filter((call) => call.response_id === null)).toHaveLength(2);
  for (const call of calls!) {
    expect(call).toMatchObject({ input_tokens: 100, cached_tokens: 50, prompt_version: 11 });
    expect(Number(call.cost_usd)).toBeGreaterThan(0);
  }
});

test("a vague answer gets a follow-up, then makes room for what we must still learn", async ({
  page,
}) => {
  await answer(page, "Something vague");
  await expect(about(page, "definition.overview")).toBeVisible();
  // The questions left in this part are needed for the rest of it.
  await answer(page, "Still vague");
  await expect(about(page, "definition.problem")).toBeVisible({ timeout: 10_000 });
  const { project } = await openedProject(page);
  const { data } = await database()
    .from("session_items")
    .select("state")
    .eq("project_id", project)
    .eq("item", "definition.overview")
    .single();
  // It is not taken for an answer: the review shows it as unclear.
  expect(data!.state).toBe("unclear");
});

test("a client who does not understand gets simpler words once, then moves on", async ({
  page,
}) => {
  const { project } = await openedProject(page);
  await answer(page, "I don't understand");
  await expect(
    page.getByRole("heading", { name: "Simpler question about definition.overview?" }),
  ).toBeVisible();
  // Nothing was learned from it, and nothing was guessed.
  expect(await findings(project)).toEqual([]);

  await answer(page, "Sorry, I still don't understand");
  await expect(about(page, "definition.problem")).toBeVisible();
  const { data } = await database()
    .from("session_items")
    .select("state")
    .eq("project_id", project)
    .eq("item", "definition.overview")
    .single();
  expect(data!.state).toBe("unresolved");
  expect(await findings(project)).toEqual([]);
});

test("a topic left out is shown with the reason, and can come back", async ({ page }) => {
  const { project } = await openedProject(page);
  await answer(page, "It needs no design at all");
  await expect(about(page, "definition.problem")).toBeVisible();
  await button(page, "Pause and leave").click();
  await expect(page.getByText("We left some topics out.")).toBeVisible();
  await openAnswers(page);
  await expect(page.getByRole("heading", { name: "Topics we left out" })).toBeVisible();
  const topic = page.getByRole("listitem").filter({ hasText: "You said it needs no design." });
  await expect(topic).toContainText("How it looks and feels");
  await expect(topic.locator("mark")).toHaveText("no design");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await topic.getByRole("button", { name: "Discuss this topic" }).click();
  await expect(page.getByText("We’ll ask you about that topic too.")).toBeVisible();
  await expect(topic).toHaveCount(0);
  const { data } = await database()
    .from("category_skips")
    .select("status")
    .eq("project_id", project);
  expect(data).toEqual([{ status: "reopened" }]);
});

test("a changed answer is read again, and the old reading no longer counts", async ({ page }) => {
  const { project } = await openedProject(page);
  await answer(page, "We run a clinic");
  await expect(about(page, "definition.problem")).toBeVisible();
  await page.getByRole("link", { name: "Previous question" }).click();
  await expect(page.getByText("Changing an earlier answer")).toBeVisible();
  await page.getByRole("textbox").fill("We run a hospital");
  await button(page, "Save changes").click();
  await expect(about(page, "definition.problem")).toBeVisible();
  await expect
    .poll(async () =>
      (await findings(project)).map(({ statement, outdated }) => [statement, outdated]),
    )
    .toEqual([
      ["Understood: We run a clinic", true],
      ["Understood: We run a hospital", false],
    ]);
});

test("the question and the document fill a wide window", async ({ page }) => {
  const draft = page.getByRole("complementary", { name: /Your document/ });
  const form = page.getByRole("textbox", { name: "Something different, or more detail" });
  const sizes = [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1300 },
  ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    const document = (await draft.boundingBox())!;
    const question = (await form.boundingBox())!;
    // Side by side, and nothing is left over at the right edge or below.
    expect(document.x).toBeGreaterThan(question.x + question.width);
    expect(document.x + document.width).toBeGreaterThan(size.width - 20);
    expect(document.x + document.width).toBeLessThanOrEqual(size.width);
    expect(document.height).toBeGreaterThanOrEqual(size.height);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await draft.boundingBox())!.y).toBeGreaterThan((await form.boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a client asks what a question means, and nothing about their answer changes", async ({
  page,
}) => {
  const { project } = await openedProject(page);
  const box = page.getByRole("textbox", { name: "Something different, or more detail" });
  await box.fill("Half an answer");
  await button(page, "Ask about this question").click();
  const panel = page.getByRole("region", { name: "Ask about this question" });
  const ask = panel.getByRole("textbox", { name: "What isn’t clear?" });
  await expect(ask).toBeFocused();
  await ask.fill("What is a business?");
  // Enter asks. It must not send the answer.
  await ask.press("Enter");
  await expect(panel).toContainText("Explained: What is a business? (0 before)");
  await expect(ask).toHaveValue("");
  await panel.getByRole("button", { name: "Give me an example" }).click();
  await expect(panel).toContainText("Explained: Give me an example (1 before)");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(button(page, "Ask about this question")).toBeFocused();
  await expect(box).toHaveValue("Half an answer");
  expect(await findings(project)).toEqual([]);
  const { data } = await database().from("responses").select("id").eq("project_id", project);
  expect(data).toEqual([]);

  // It works for the next question, and when changing an earlier answer.
  await button(page, "Save and continue").click();
  await expect(about(page, "definition.problem")).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.getByRole("link", { name: "Previous question" }).click();
  await expect(page.getByText("Changing an earlier answer")).toBeVisible();
  await button(page, "Ask about this question").click();
  await panel.getByRole("button", { name: "Say it more simply" }).click();
  await expect(panel).toContainText("Explained: Say it more simply");
});

test("the project page describes the product, without questions or answers", async ({ page }) => {
  const { project } = await openedProject(page);
  await answer(page, "We run a clinic");
  await expect(about(page, "definition.problem")).toBeVisible();
  await button(page, "Pause and leave").click();
  const article = page.getByRole("article", { name: "About your product" });
  await expect(article).toContainText("Clinic booking in short.");
  await expect(article.getByRole("heading", { name: "What you’re building" })).toBeVisible();
  await expect(article).toContainText("It is about: Understood: We run a clinic");
  await expect(page.getByText("AI question about")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

  // It is written once, and again only when the answers say something else.
  const written = async () => {
    const { data } = await database()
      .from("ai_calls")
      .select("id")
      .eq("project_id", project)
      .eq("purpose", "write_summary");
    return data!.length;
  };
  const before = await written();
  await page.reload();
  await expect(article).toContainText("Clinic booking in short.");
  expect(await written()).toBe(before);
  await openAnswers(page);
  await page.getByRole("link", { name: "Change" }).first().click();
  await page.getByRole("textbox").fill("We run a hospital");
  await button(page, "Save changes").click();
  await expect(
    about(page, "definition.problem").or(page.getByText("We run a hospital")),
  ).toBeVisible();
  await page.goto(`/projects/${project}`);
  await expect(article).toContainText("We run a hospital");
  await expect(article).not.toContainText("We run a clinic");
});
