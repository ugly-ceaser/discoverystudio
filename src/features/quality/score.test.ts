import { describe, expect, it } from "vitest";
import {
  compare,
  statusOf,
  summarise,
  total,
  WEIGHTS,
  withRetries,
  type Judgement,
  type Report,
  type Result,
  type Scores,
} from "./score";

const scores = (value: number, more: Partial<Scores> = {}): Scores => ({
  groundedness: value,
  relevance: value,
  context: value,
  usefulness: value,
  novelty: value,
  clarity: value,
  ...more,
});
const judged = (value: number, more: Partial<Judgement> = {}): Judgement => ({
  scores: scores(value),
  confidence: 0.9,
  critical: [],
  why: "",
  ...more,
});
const result = (value: number, more: Partial<Result> = {}): Result => ({
  id: "a",
  status: statusOf([], judged(value), true),
  broken: [],
  missed: [],
  tries: [],
  judged: judged(value),
  score: value,
  recall: null,
  ms: 1000,
  usd: 0.01,
  calls: 2,
  refused: [],
  output: { lines: [], next: null, source: null },
  ...more,
});
const report = (results: Result[], settings: Report["settings"] = {}): Report => ({
  fingerprint: "x",
  at: "2026-12-25T00:00:00Z",
  settings: { cases: 1, criteria: 1, judge: "j", ...settings },
  summary: summarise(results),
  results,
});

describe("the score", () => {
  it("weighs every dimension, and together they make 100", () => {
    expect(Object.values(WEIGHTS).reduce((sum, weight) => sum + weight, 0)).toBe(100);
    expect(total(scores(100, { groundedness: 0 }))).toBe(70);
    expect(total(scores(100, { clarity: 0 }))).toBe(90);
  });

  it("never lets a high score hide something critical or a missed expectation", () => {
    expect(statusOf([], judged(100, { critical: ["made up"] }), true)).toBe("FAILED");
    expect(statusOf(["missed"], judged(100), true)).toBe("FAILED");
  });

  it("asks for a person near the line, or when the judge is unsure", () => {
    expect(statusOf([], judged(77), true)).toBe("NEEDS_HUMAN_REVIEW");
    expect(statusOf([], judged(100, { confidence: 0.3 }), true)).toBe("NEEDS_HUMAN_REVIEW");
    expect(statusOf([], judged(90), true)).toBe("PASSED");
    expect(statusOf([], judged(50), true)).toBe("FAILED");
  });

  it("does not call a case passed when the judge gave no answer", () => {
    expect(statusOf([], null, true)).toBe("NOT_EVALUATED");
    expect(statusOf([], null, false)).toBe("PASSED");
    expect(summarise([result(0, { judged: null, score: null })]).score).toBeNull();
  });
});

describe("withRetries", () => {
  const runs = (...results: Result[]) => {
    let calls = 0;
    return { run: async () => results[calls++]!, count: () => calls };
  };
  const failed = result(100, { status: "FAILED", missed: ["m"] });

  it("fails what fails most of the time, and never just passes the rest", async () => {
    expect((await withRetries(runs(failed, failed, result(100)).run)).status).toBe("FAILED");
    const once = await withRetries(runs(failed, result(100), result(100)).run);
    expect(once.status).toBe("NEEDS_HUMAN_REVIEW");
    expect(once.tries).toEqual(["FAILED", "PASSED", "PASSED"]);
  });

  it("gives a broken rule no second chance, also when it shows up later", async () => {
    const broken = result(100, { status: "FAILED", broken: ["b"] });
    const first = runs(broken);
    expect((await withRetries(first.run)).status).toBe("FAILED");
    expect(first.count()).toBe(1);
    expect((await withRetries(runs(failed, result(100), broken).run)).status).toBe("FAILED");
  });
});

describe("compare", () => {
  const before = report([result(90)]);

  it("stops a release that made things worse", () => {
    const now = compare(before, report([result(84)]));
    expect(now).toMatchObject({ verdict: "regressed", blocks: true });
    const worse = judged(90, { scores: scores(90, { clarity: 50 }) });
    const one = compare(before, report([result(90, { judged: worse })]));
    expect(one.reasons).toEqual(["clarity fell from 90 to 50"]);
  });

  it("sees small changes as noise and larger ones as better", () => {
    expect(compare(before, report([result(87)])).verdict).toBe("same");
    expect(compare(before, report([result(98)])).verdict).toBe("improved");
  });

  it("warns about time and cost without stopping", () => {
    const slow = compare(before, report([result(90, { ms: 2000 })]));
    expect(slow).toMatchObject({ verdict: "slower", blocks: false });
    const dear = compare(before, report([result(90, { usd: 0.02 })]));
    expect(dear).toMatchObject({ verdict: "dearer", blocks: false });
  });

  it("does not compare other cases, criteria or judges, but still stops failures", () => {
    const other = compare(before, report([result(60, { status: "FAILED" })], { cases: 2 }));
    expect(other).toMatchObject({ verdict: "not_comparable", blocks: true });
    expect(compare(null, report([result(95)])).blocks).toBe(false);
    const unseen = report([result(0, { status: "NOT_EVALUATED", judged: null, score: null })]);
    expect(compare(null, unseen).blocks).toBe(true);
  });
});
