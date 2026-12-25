import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { INTERVIEW_VERSION, LIMITS } from "../../src/features/discovery/interview/categories";
import {
  nextTarget,
  preparedQuestion,
  type Interview,
} from "../../src/features/discovery/interview/engine";
import {
  asNewVisitor,
  database,
  finishSetup,
  newEmail,
  openAnswers,
  openedProject,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await asNewVisitor(page);
  await finishSetup(page, newEmail());
  await page.getByRole("button", { name: "Start discovery" }).click();
  await expect(page.getByRole("heading", { name: questions[0]!.text })).toBeVisible();
});

/** The prepared questions, in the order a client who answers everything meets them. */
const questions = (() => {
  const interview: Interview = {
    version: INTERVIEW_VERSION,
    // The type that finishSetup chooses.
    type: "mobile_app",
    limits: LIMITS,
    asked: [],
    items: {},
    skippedCategories: [],
    notApplicable: [],
  };
  const all = [];
  for (let next = nextTarget(interview); next; next = nextTarget(interview)) {
    interview.asked.push(next);
    interview.items[next.item] = "answered";
    all.push({ ...next, ...preparedQuestion(next, "Clinic booking") });
  }
  return all;
})();
const firstOf = (category: string) => questions.find((question) => question.category === category)!;

const heading = (page: Page, text: string) => page.getByRole("heading", { name: text, level: 1 });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const box = (page: Page) =>
  page.getByRole("textbox", { name: "Something different, or more detail" });
const next = (page: Page) => button(page, "Save and continue").click();
async function expectAccessible(page: Page) {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test("a client answers with suggestions, words or both, to the end", async ({ page }) => {
  test.setTimeout(90_000);
  await expect(page.getByText(questions[0]!.why)).toBeVisible();
  await expectAccessible(page);
  await next(page);
  await expect(page.getByText("Choose or write an answer")).toBeVisible();

  for (const [index, question] of questions.entries()) {
    await expect(heading(page, question.text)).toBeVisible();
    if (index > 0) await expect(heading(page, question.text)).toBeFocused();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    // Clients never see how many questions there were or could be.
    await expect(page.getByText(/question \d|\d+ questions|of up to/i)).toHaveCount(0);
    await expect(page.locator("[name=chosen]:checked")).toHaveCount(0);
    await expect(page.getByText(question.details[0]!)).toBeVisible();
    if (index % 3 !== 1) {
      await page.getByLabel(question.suggestions[0]!, { exact: true }).check();
      if (question.multiple)
        await page.getByLabel(question.suggestions[1]!, { exact: true }).check();
    }
    if (index % 3 !== 0) await box(page).fill(`Words <b>${index}</b>`);
    await next(page);
  }
  await expect(page.getByRole("heading", { name: "Your answers are in" })).toBeVisible();
  await expect(button(page, "Answer more questions")).toHaveCount(0);
  await expectAccessible(page);
  await openAnswers(page);
  await expect(page.getByText("Words <b>1</b>", { exact: true })).toBeVisible();
  const [one, two] = questions[0]!.suggestions;
  await expect(page.getByText(`You chose: ${one}; ${two}`)).toBeVisible();
  await expectAccessible(page);
});

test("not sure, doesn't apply and skipped stay different", async ({ page }) => {
  test.setTimeout(60_000);
  await box(page).fill("Still deciding");
  await button(page, "I’m not sure").click();
  await expect(heading(page, questions[1]!.text)).toBeVisible();
  await button(page, "This doesn’t apply").click();
  await expect(heading(page, questions[2]!.text)).toBeVisible();
  await button(page, "Skip for now").click();
  await expect(heading(page, questions[3]!.text)).toBeVisible();
  await button(page, "Skip this topic").click();
  await expect(heading(page, firstOf("functions").text)).toBeVisible();
  await button(page, "Finish now").click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish now" }).click();

  await expect(page.getByRole("heading", { name: "Your answers are in" })).toBeVisible();
  await openAnswers(page);
  const answer = (text: string) => page.getByRole("listitem").filter({ hasText: text });
  await expect(answer(questions[0]!.text)).toContainText("You weren’t sure");
  await expect(answer(questions[0]!.text)).toContainText("Still deciding");
  await expect(answer(questions[1]!.text)).toContainText("Doesn’t apply");
  await expect(answer(questions[2]!.text)).toContainText("Skipped");
  await expect(answer(firstOf("functions").text)).toContainText("Not answered");
  await expectAccessible(page);

  // Coming back offers what was left, but never asks about what was settled.
  await page.getByRole("link", { name: "Back to Clinic booking" }).click();
  await button(page, "Answer more questions").click();
  await expect(heading(page, firstOf("functions").text)).toBeVisible();
});

test("a client goes back, changes an answer and carries on", async ({ page }) => {
  test.setTimeout(60_000);
  const [first, second, third] = questions;
  await page.getByLabel(first!.suggestions[0]!, { exact: true }).check();
  await next(page);
  await expect(heading(page, second!.text)).toBeVisible();
  await box(page).fill("Second words");
  await next(page);
  await expect(heading(page, third!.text)).toBeVisible();
  await box(page).fill("Half an ans");

  await page.getByRole("link", { name: "Previous question" }).click();
  await expect(heading(page, second!.text)).toBeVisible();
  await expect(box(page)).toHaveValue("Second words");
  await page.getByRole("link", { name: "Previous question" }).click();
  await expect(heading(page, first!.text)).toBeVisible();
  await expect(page.getByLabel(first!.suggestions[0]!, { exact: true })).toBeChecked();
  await expect(page.getByText("Changing an earlier answer")).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel(first!.suggestions[0]!, { exact: true }).uncheck();
  await box(page).fill("Better words");
  await button(page, "Save changes").click();

  // Back at the open question, with the unfinished answer still there.
  await expect(heading(page, third!.text)).toBeVisible();
  await expect(box(page)).toHaveValue("Half an ans");
  await button(page, "Pause and leave").click();
  await expect(page.getByRole("heading", { name: "Discovery is paused" })).toBeVisible();
  await openAnswers(page);
  await expect(page.getByText("Better words")).toBeVisible();
  await expect(page.getByText("Your earlier answer is kept too.")).toBeVisible();
  await page.getByRole("link", { name: "Back to Clinic booking" }).click();
  await button(page, "Continue discovery").click();
  await expect(heading(page, third!.text)).toBeVisible();
});

test("a lost reply saves once, and an old tab changes nothing", async ({ page, context }) => {
  const old = await context.newPage();
  await old.goto(page.url());
  await box(page).fill("Only once");
  let dropped = false;
  await page.route("**/discovery", async (route) => {
    if (route.request().method() !== "POST" || dropped) return route.continue();
    dropped = true;
    await route.fetch();
    await route.abort();
  });
  await next(page);
  await expect(page.getByText("We couldn’t save that.")).toBeVisible();
  await next(page);
  await expect(heading(page, questions[1]!.text)).toBeVisible();

  await old.getByLabel(questions[0]!.suggestions[0]!, { exact: true }).check();
  await next(old);
  await expect(old.getByText("This changed in another tab or on another device.")).toBeVisible();
  await page.goto(page.url().replace("/discovery", "/answers"));
  await expect(page.getByText("Only once")).toHaveCount(1);
  await expect(page.getByText("You chose:")).toHaveCount(0);
});

test("a turn cut off halfway carries on when the page opens again", async ({ page }) => {
  const { project, user } = await openedProject(page);
  const { data: question } = await database()
    .from("questions")
    .select("id")
    .eq("project_id", project)
    .single();
  // Only the first half of the turn, as if the server had stopped there.
  const { data } = await database().rpc("record_response", {
    p_project: project,
    p_user: user,
    p_version: 1,
    p_question: question!.id,
    p_kind: "answered",
    p_key: crypto.randomUUID(),
    p_text: "Saved before the crash",
  });
  expect(data).toBe("ok");
  // For now, another request could still be working on it.
  await page.goto(`/projects/${project}/discovery`);
  await expect(page.getByText("Your answer is saved.")).toBeVisible();
  // Once it is clear that it stopped, this page takes over by itself.
  await database()
    .from("discovery_sessions")
    .update({ turn_started_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("project_id", project);
  await expect(heading(page, questions[1]!.text)).toBeVisible({ timeout: 10_000 });
  await page.goto(`/projects/${project}/answers`);
  await expect(page.getByText("Saved before the crash")).toBeVisible();
});

test("when nobody can explain a question, the client learns what to do instead", async ({
  page,
}) => {
  await button(page, "Ask about this question").click();
  await button(page, "Say it more simply").click();
  await expect(page.getByText("We can’t explain it right now.")).toBeVisible();
  await button(page, "I’m not sure").click();
  await expect(heading(page, questions[1]!.text)).toBeVisible();
});
