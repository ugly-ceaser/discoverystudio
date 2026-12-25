import { describe, expect, it, vi } from "vitest";
import type { Interview, ItemState } from "./engine";
import type { LoadedInterview } from "./queries";
import { missedAnswers, reviewTopics, toConflicts, type ReviewLine } from "./review";

vi.mock("server-only", () => ({}));

/** What sessions of version 3 began with, and keep. */
const LIMITS = { total: 40, category: 5, categories: { functionality: 8 }, clarifications: 2 };
const INTERVIEW_VERSION = 3;

const line = (id: string, change: Partial<ReviewLine> = {}): ReviewLine => ({
  id,
  item: "business.what",
  classification: "INFERRED",
  source: "ai",
  statement: `Line ${id}`,
  evidence: [{ response: `r-${id}`, written: true, quote: `words ${id}` }],
  ...change,
});
const rules = (items: Record<string, ItemState> = {}, notApplicable: string[] = []): Interview => ({
  version: INTERVIEW_VERSION,
  type: "web_app",
  limits: LIMITS,
  asked: [],
  items,
  skippedCategories: [],
  notApplicable,
});
const topic = (key: string, interview: Interview, lines: ReviewLine[]) =>
  reviewTopics(interview, lines).find((one) => one.key === key);

describe("reviewTopics", () => {
  it("is approved only when every line is", () => {
    const confirmed = line("a", { classification: "CLIENT_CONFIRMED" });
    expect(topic("business", rules(), [confirmed])!.approved).toBe(true);
    expect(topic("business", rules(), [confirmed, line("b")])!.approved).toBe(false);
    expect(topic("business", rules(), [])!.approved).toBe(false);
  });

  it("keeps unclear readings away from the lines", () => {
    const doubt = line("a", { classification: "UNRESOLVED" });
    const found = topic("business", rules({ "business.what": "unresolved" }), [doubt])!;
    expect(found.lines).toEqual([]);
    expect(found.points).toEqual([doubt]);
    // The point says it better than the name of the item, so the item is not listed twice.
    expect(found.unclear).toEqual([]);
  });

  it("drops a doubt that a later answer cleared up", () => {
    const doubt = line("a", { classification: "UNRESOLVED" });
    expect(topic("business", rules({ "business.what": "covered" }), [doubt])!.points).toEqual([]);
  });

  it("tells unsure, unclear and not discussed apart", () => {
    const found = topic(
      "business",
      rules({ "business.what": "unsure", "business.why_now": "partly" }),
      [],
    )!;
    expect(found.unsure.map(({ key }) => key)).toEqual(["business.what"]);
    expect(found.unclear.map(({ key }) => key)).toEqual(["business.why_now"]);
    expect(topic("goals", rules(), [])!.notDiscussed.length).toBeGreaterThan(0);
  });

  it("leaves out topics that do not apply", () => {
    expect(topic("design", rules({}, ["design"]), [])).toBeUndefined();
  });
});

describe("missedAnswers", () => {
  const interview = (state: ItemState, kind = "answered") =>
    ({
      questions: [{ item: "business.what", response: { id: "r1", kind, text: "x", chosen: [] } }],
      rules: rules({ "business.what": state }),
    }) as unknown as LoadedInterview;
  const using = line("a", { evidence: [{ response: "r1", written: true, quote: "x" }] });

  it("finds an answer nobody has read", () => {
    expect(missedAnswers(interview("answered"), [])).toHaveLength(1);
  });
  it("leaves the others alone", () => {
    expect(missedAnswers(interview("answered"), [using])).toEqual([]);
    expect(missedAnswers(interview("covered"), [])).toEqual([]);
    expect(missedAnswers(interview("unresolved"), [])).toEqual([]);
    expect(missedAnswers(interview("unsure", "unsure"), [])).toEqual([]);
  });
});

describe("toConflicts", () => {
  const lines = [line("a"), line("b", { item: "goals.result" })];
  const found = (first: number, second: number, problem = "Which one?") => ({
    first,
    second,
    problem,
  });

  it("quotes the client on both sides", () => {
    expect(toConflicts([found(1, 2)], lines)).toEqual([
      {
        item: "goals.result",
        classification: "UNRESOLVED",
        statement: "Which one?",
        evidence: [
          { response: "r-a", kind: "written", quote: "words a" },
          { response: "r-b", kind: "written", quote: "words b" },
        ],
      },
    ]);
  });
  it("refuses pairs that do not exist, empty reasons and repeats", () => {
    expect(toConflicts([found(1, 1), found(0, 2), found(1, 9), found(1, 2, " ")], lines)).toEqual(
      [],
    );
    expect(toConflicts([found(1, 2), found(2, 1)], lines)).toHaveLength(1);
  });
});
