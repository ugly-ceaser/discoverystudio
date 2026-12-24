import { describe, expect, it, vi } from "vitest";
import { LIMITS } from "./categories";
import { buildDocument } from "./document";
import type { Interview, ItemState } from "./engine";
import type { InterviewQuestion } from "./queries";
import { reviewTopics, type ReviewLine } from "./review";

vi.mock("server-only", () => ({}));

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
function build(lines: ReviewLine[], items: Record<string, ItemState> = {}, skips: never[] = []) {
  const rules: Interview = {
    limits: LIMITS,
    asked: [],
    items,
    skippedCategories: [],
    notApplicable: [],
  };
  const questions = [question(1, "business.what"), question(2, "goals.problem"), question(3, "x")];
  return buildDocument(
    project,
    { questions, rules, skips },
    reviewTopics(rules, lines),
    "2026-12-24T00:00:00Z",
  );
}

describe("buildDocument", () => {
  it("copies every approved line once, numbered in the order of the checklist", () => {
    const { topics } = build([
      line("c", "goals.problem", "r2"),
      line("b", "business.why_now", "r1"),
      line("a", "business.what", "r1"),
    ]);
    expect(topics.map(({ title }) => title)).toEqual(["Business overview", "Goals and objectives"]);
    expect(topics.flatMap(({ lines }) => lines.map(({ ref, text }) => [ref, text]))).toEqual([
      ["1.1", "Line a"],
      ["1.2", "Line b"],
      ["2.1", "Line c"],
    ]);
  });

  it("points each quote at its answer, and lists only the answers it used", () => {
    const { topics, answers } = build([line("a", "business.what", "r1")]);
    expect(topics[0]!.lines[0]!.quotes).toEqual([{ written: true, quote: "Words", answer: 1 }]);
    expect(answers.map(({ number }) => number)).toEqual([1]);
  });

  it("never lists something unclear as a requirement", () => {
    const doubt = line("d", "goals.problem", "r2", { classification: "UNRESOLVED" });
    const { topics, open } = build([line("a", "business.what", "r1"), doubt], {
      "goals.problem": "unresolved",
      "goals.result": "unsure",
    });
    expect(topics.flatMap(({ lines }) => lines.map(({ id }) => id))).toEqual(["a"]);
    expect(open).toContainEqual(expect.objectContaining({ why: "unclear", detail: "Line d" }));
    expect(open).toContainEqual(
      expect.objectContaining({ why: "unsure", about: "The wanted result" }),
    );
  });

  it("keeps what does not apply apart from what is missing", () => {
    const { leftOut, open } = build([], { "payments.taken": "not_applicable" });
    expect(leftOut).toEqual([
      { title: "Payments and other services: Whether money is taken", reason: null, quotes: [] },
    ]);
    expect(open.some(({ about }) => about === "Whether money is taken")).toBe(false);
  });

  it("shows the question with an answer that is copied as it was given", () => {
    const [topic] = build([line("a", "business.what", "r1", { source: "answer" })]).topics;
    expect(topic!.lines[0]!.asked).toBe("Question 1?");
  });
});
