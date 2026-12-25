import { describe, expect, it, vi } from "vitest";
import { categoriesFor } from "./categories";
import { linesOf } from "./blueprint";
import { buildDocument, contentsOf, type DocumentContent } from "./document";
import type { Interview, ItemState } from "./engine";
import type { InterviewQuestion } from "./queries";
import { reviewTopics, type ReviewLine } from "./review";
import type { Suggestion } from "./suggestions";

vi.mock("server-only", () => ({}));

/** What sessions of version 3 began with, and keep. */
const LIMITS = { total: 40, category: 5, categories: { functionality: 8 }, clarifications: 2 };
const INTERVIEW_VERSION = 3;
const categories = categoriesFor(3);

const project = {
  name: "Clinic",
  type: "website",
  company: "",
  client_role: null,
  idea: "Booking",
};
const question = (sequence: number, item: string, text = `Words ${sequence}`) =>
  ({
    id: `q${sequence}`,
    sequence,
    item,
    text: `Question ${sequence}?`,
    response: { id: `r${sequence}`, kind: "answered", text, chosen: [] },
  }) as unknown as InterviewQuestion;
const line = (id: string, item: string, response: string, more: Partial<ReviewLine> = {}) => ({
  id,
  item,
  classification: "CLIENT_CONFIRMED",
  source: "ai",
  statement: `Line ${id}`,
  evidence: [{ response, written: true, quote: "Words" }],
  ...more,
});
const suggestion = (id: string, section: string, more: Partial<Suggestion> = {}): Suggestion => ({
  id,
  section,
  title: `Title ${id}`,
  statement: `We suggest ${id}`,
  means: `It means ${id}`,
  based_on: ["a"],
  status: "accepted",
  own_words: null,
  ...more,
});
type Options = NonNullable<Parameters<typeof buildDocument>[4]>;
function build(
  lines: ReviewLine[],
  items: Record<string, ItemState> = {},
  options: Options = {},
  type = "web_app",
) {
  const rules: Interview = {
    version: INTERVIEW_VERSION,
    type,
    limits: LIMITS,
    asked: [],
    items,
    skippedCategories: [],
    notApplicable: [],
  };
  const questions = [question(1, "business.what"), question(2, "goals.problem"), question(3, "x")];
  return buildDocument(
    project,
    { questions, rules, skips: [] },
    reviewTopics(rules, lines),
    "2026-12-24T00:00:00Z",
    options,
  );
}
/** The section, with whatever stands in it. */
const at = (content: ReturnType<typeof build>, key: string) =>
  content.topics.find((one) => one.key === key);
const lines = (content: ReturnType<typeof build>) => content.topics.flatMap(({ lines }) => lines);

describe("buildDocument", () => {
  it("copies every approved line once, into its section of the master structure", () => {
    const content = build([
      line("c", "goals.problem", "r2"),
      line("b", "business.why_now", "r1"),
      line("a", "business.what", "r1"),
    ]);
    expect(lines(content).map(({ ref, text }) => [ref, text])).toEqual([
      ["4.1", "Line a"],
      ["5.1", "Line b"],
      ["5.2", "Line c"],
    ]);
    expect(at(content, "background")!.title).toBe("Background and problem statement");
  });

  it("arranges the same lines as a blueprint, whatever is being built", () => {
    const all = categories.flatMap(({ items }) => items.map(({ key }) => line(key, key, "r1")));
    const own = [...all, line("d", "goals.problem", "r1")];
    for (const type of ["web_app", "mobile_app", "website", "not_sure"]) {
      const content = build(own, {}, {}, type);
      expect(content.format).toBe(3);
      expect(
        linesOf(content.blueprint!)
          .map(({ id }) => id)
          .sort(),
      ).toEqual(own.map(({ id }) => id).sort());
    }
  });

  it("does not call a detail missing where its section already says something", () => {
    const rules = { version: 4, type: "website", limits: LIMITS, asked: [], items: {} };
    const about = (suggestions: Suggestion[]) => {
      const interview = { ...rules, skippedCategories: [], notApplicable: [] };
      return buildDocument(
        project,
        { questions: [question(1, "x")], rules: interview, skips: [] },
        reviewTopics(interview, [line("a", "definition.overview", "r1")]),
        "2026-12-24T00:00:00Z",
        { suggestions },
      ).open.map(({ about }) => about);
    };
    expect(about([])).toContain("What it covers");
    expect(about([suggestion("s", "scope")])).not.toContain("What it covers");
    // What we must know stays open.
    expect(about([])).toContain("The main things it does");
  });

  it("loses no line, whatever it is about and whatever is being built", () => {
    const all = categories.flatMap(({ items }) => items.map(({ key }) => line(key, key, "r1")));
    for (const type of ["web_app", "mobile_app", "website", "not_sure"])
      expect(
        lines(build(all, {}, {}, type))
          .map(({ id }) => id)
          .sort(),
      ).toEqual(all.map(({ id }) => id).sort());
  });

  it("points each quote at its answer, and lists only the answers it used", () => {
    const content = build([line("a", "business.what", "r1")]);
    expect(lines(content)[0]!.quotes).toEqual([{ written: true, quote: "Words", answer: 1 }]);
    expect(content.answers.map(({ number }) => number)).toEqual([1]);
  });

  it("never lists something unclear as a requirement, and keeps its section", () => {
    const doubt = line("d", "goals.problem", "r2", { classification: "UNRESOLVED" });
    const content = build([line("a", "business.what", "r1"), doubt], {
      "goals.problem": "unresolved",
      "goals.result": "unsure",
    });
    expect(lines(content).map(({ id }) => id)).toEqual(["a"]);
    expect(content.open).toContainEqual(
      expect.objectContaining({ why: "unclear", detail: "Line d" }),
    );
    expect(content.open).toContainEqual(
      expect.objectContaining({
        topic: "6. Product vision and objectives",
        why: "unsure",
        about: "The wanted result",
      }),
    );
    expect(at(content, "vision")).toMatchObject({ undecided: true, lines: [] });
  });

  it("keeps what does not apply apart from what is missing", () => {
    const content = build([], { "payments.taken": "not_applicable" });
    expect(content.leftOut).toEqual([
      { title: "Payments and other services: Whether money is taken", reason: null, quotes: [] },
    ]);
    expect(content.open.some(({ about }) => about === "Whether money is taken")).toBe(false);
  });

  it("shows the question with an answer that is copied as it was given", () => {
    const content = build([line("a", "business.what", "r1", { source: "answer" })]);
    expect(lines(content)[0]!.asked).toBe("Question 1?");
  });

  it("includes only the suggestions the client accepted, and says that they are ours", () => {
    const content = build(
      [line("a", "business.what", "r1")],
      {},
      {
        suggestions: [
          suggestion("yes", "testing"),
          suggestion("mine", "testing", { own_words: "Our words" }),
          suggestion("no", "risks", { status: "refused" }),
          suggestion("later", "priorities", { status: "waiting" }),
        ],
      },
    );
    expect(at(content, "testing")!.lines).toMatchObject([
      {
        ref: "35.1",
        text: "We suggest yes",
        suggested: true,
        means: "It means yes",
        from: ["4.1"],
      },
      { ref: "35.2", text: "Our words", suggested: true, changed: true },
    ]);
    // Our explanation belongs to our wording only.
    expect(at(content, "testing")!.lines[1]!.means).toBeUndefined();
    expect(JSON.stringify(content)).not.toContain("We suggest no");
    expect(at(content, "risks")).toBeUndefined();
    expect(content.omitted).toContain("38. Risks and considerations");
    expect(at(content, "priorities")).toMatchObject({ undecided: true, lines: [] });
    expect(content.open).toContainEqual(
      expect.objectContaining({ why: "waiting", about: "Title later" }),
    );
    expect(JSON.stringify(content)).not.toContain("We suggest later");
  });

  it("says so when our suggestions were never written", () => {
    const { open } = build([line("a", "business.what", "r1")], {}, { missing: ["safe"] });
    expect(open).toContainEqual(
      expect.objectContaining({ why: "not_prepared", about: "Keeping it safe and running" }),
    );
  });

  it("has the sections of one kind of product only", () => {
    const suggestions = ["stores", "workspace", "found"].map((key) => suggestion(key, key));
    const own = [line("a", "business.what", "r1")];
    const platform = (type: string) =>
      build(own, {}, { suggestions }, type)
        .topics.filter(({ number }) => /^31[A-Z]/.test(String(number)))
        .map(({ key }) => key);
    expect(platform("mobile_app")).toContain("stores");
    expect(platform("mobile_app")).not.toContain("workspace");
    expect(platform("website")).toContain("found");
    expect(platform("web_app")).toContain("workspace");
    expect(platform("not_sure")).toEqual([]);
  });

  it("still opens documents that were approved in the first format", () => {
    const old = {
      format: 1,
      topics: [{ key: "business", number: 1, title: "Business overview", lines: [] }],
      open: [{}],
      leftOut: [],
      answers: [],
    } as unknown as DocumentContent;
    expect(contentsOf(old).map(({ title }) => title)).toEqual([
      "The idea",
      "1. Business overview",
      "Open questions",
    ]);
  });
});
