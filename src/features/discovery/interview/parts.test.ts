import { describe, expect, it } from "vitest";
import { allItems, INTERVIEW_VERSION, LIMITS, parts, skippable } from "./categories";
import {
  extraLimits,
  ITEM_STATES,
  nextTarget,
  openPoints,
  PACE,
  preparedQuestion,
  reopened,
  type Interview,
  type ItemState,
} from "./engine";

const fresh = (change: Partial<Interview> = {}): Interview => ({
  version: INTERVIEW_VERSION,
  type: "web_app",
  limits: LIMITS,
  asked: [],
  items: {},
  skippedCategories: [],
  notApplicable: [],
  ...change,
});
function play(interview: Interview, judge: (item: string) => ItemState) {
  for (let next = nextTarget(interview); next; next = nextTarget(interview)) {
    interview.asked.push({ category: next.category, item: next.item });
    interview.items[next.item] = judge(next.item);
    if (interview.asked.length > 60) throw new Error("It does not end");
  }
  return interview;
}
const count = (interview: Interview) =>
  Object.fromEntries(
    parts.map(({ key }) => [key, interview.asked.filter((q) => q.category === key).length]),
  );
const areas = parts.flatMap(({ items }) => items);

describe("the four parts", () => {
  it("have the agreed allowances, 20 questions together", () => {
    expect(parts.map(({ key }) => [key, LIMITS.categories[key]])).toEqual([
      ["definition", 4],
      ["scope", 5],
      ["functions", 8],
      ["done", 3],
    ]);
    expect(LIMITS).toMatchObject({ total: 20, category: 0, clarifications: 2 });
  });
  it("share no key with the interviews that began before them", () => {
    expect(new Set(allItems.map(({ key }) => key)).size).toBe(allItems.length);
    for (const { key, items } of parts)
      for (const item of items) expect(item.key.startsWith(`${key}.`)).toBe(true);
  });
  it("have a prepared question, explained and about the client's project, for all we must know", () => {
    for (const item of areas) {
      expect(item.find, item.key).toBeTruthy();
      if (item.must) expect(item.question, item.key).toBeDefined();
      if (!item.question) continue;
      const { text, why, suggestions, details } = preparedQuestion(
        { item: item.key },
        "GreenBasket",
      );
      expect(text, item.key).toContain("GreenBasket");
      expect(text.length).toBeLessThanOrEqual(200);
      expect(text.match(/\?/g), item.key).toHaveLength(1);
      expect(why.match(/[.!?](\s|$)/g)!.length, item.key).toBeGreaterThanOrEqual(2);
      expect(suggestions.length).toBeGreaterThanOrEqual(3);
      expect(new Set(suggestions).size).toBe(suggestions.length);
      expect(details).toHaveLength(suggestions.length);
      for (const detail of details) expect(detail, item.key).toMatch(/^.{10,120}\.$/);
    }
  });
  it("say 'your project' when a name is missing or far too long", () => {
    const text = (name: string | null) => preparedQuestion({ item: "done.outcomes" }, name).text;
    expect(text(null)).toContain("your project");
    expect(text("x".repeat(61))).toContain("your project");
    expect(text("Cash $& Carry")).toContain("Cash $& Carry");
  });
});

describe("how many questions", () => {
  it("stays well under the maximum when answers are clear", () => {
    const all = play(fresh(), () => "covered");
    expect(all.asked).toHaveLength(14);
    expect(openPoints(all).unclear).toEqual([]);
  });
  it("never passes a limit when no answer is ever clear, and still reaches every part", () => {
    const all = play(fresh(), () => "unclear");
    expect(count(all)).toEqual(LIMITS.categories);
    expect(all.asked).toHaveLength(20);
  });
  it("is fewer when one answer tells us several things", () => {
    const told = { "definition.problem": "covered", "functions.rules": "covered" } as const;
    const all = play(fresh({ items: { ...told } }), () => "covered");
    expect(all.asked.map(({ item }) => item)).not.toContain("functions.rules");
    expect(all.asked.length).toBeLessThanOrEqual(14);
  });
  it("holds in 2,000 random interviews, and every one ends", () => {
    const broken: string[] = [];
    let state = 7;
    const random = () => (state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let run = 1; run <= 2_000; run++) {
      const interview = fresh();
      const rule = (holds: boolean, name: string) => holds || broken.push(`${run}: ${name}`);
      for (let next = nextTarget(interview); next; next = nextTarget(interview)) {
        interview.asked.push({ category: next.category, item: next.item });
        for (const { key } of areas)
          if (key === next.item || random() < 0.05)
            interview.items[key] = ITEM_STATES[Math.floor(random() * ITEM_STATES.length)]!;
        const mine = interview.asked.filter(({ category }) => category === next!.category);
        rule(mine.length <= LIMITS.categories[next.category]!, "part limit");
        rule(mine.length - new Set(mine.map(({ item }) => item)).size <= 2, "clarifications");
        const tail = interview.asked.slice(-4);
        rule(tail.length < 4 || new Set(tail.map(({ item }) => item)).size > 1, "follow-ups");
        if (interview.asked.length > 20) {
          rule(false, "total");
          break;
        }
      }
    }
    expect(broken).toEqual([]);
  });
  it("allows two follow-ups in a row, also after an admin allowed more questions", () => {
    const limits = extraLimits(LIMITS);
    expect(limits).toMatchObject({ total: 25, category: 0 });
    const item = "functions.features";
    const asked = [1, 2, 3].map(() => ({ category: "functions", item }));
    expect(nextTarget(fresh({ limits, asked, items: { [item]: "unclear" } }))!.item).not.toBe(item);
  });
});

describe("a question the client did not understand", () => {
  const overview = { category: "definition", item: "definition.overview" };
  it("can be asked again in simpler words, even the first one", () => {
    const again = fresh({ asked: [overview], items: { [overview.item]: "open" } });
    expect(nextTarget(again)!.item).toBe(overview.item);
  });
  it("gives way once what we must know needs the places that are left", () => {
    const twice = fresh({ asked: [overview, overview], items: { [overview.item]: "unclear" } });
    expect(nextTarget(twice)!.item).toBe("definition.problem");
  });
});

describe("the clock", () => {
  const asked = [{ category: "definition", item: "definition.overview" }];
  const items = { "definition.overview": "unclear" } as const;
  const at = (minutes: number | undefined) =>
    nextTarget(fresh({ asked, items: { ...items }, minutes }))?.item;
  it("asks only what we must know once time runs short, then ends", () => {
    expect(at(0)).toBe("definition.overview");
    expect(at(PACE.brief)).toBe("definition.problem");
    // One for each part that had none.
    expect(at(PACE.last)).toBe("scope.journeys");
    expect(at(PACE.end)).toBeUndefined();
  });
  it("stops counting when the client chooses to go on", () => {
    expect(nextTarget(reopened(fresh({ asked, minutes: 60 })))).not.toBeNull();
  });
});

describe("areas that have no place in a product", () => {
  it("can be left out one by one, but never what the product is or when it is done", () => {
    const keys = skippable(INTERVIEW_VERSION).map(({ key }) => key);
    expect(keys).toContain("functions.exceptions");
    expect(keys).toContain("scope.design");
    for (const key of ["definition.overview", "functions.features", "done.acceptance"])
      expect(keys).not.toContain(key);
  });
  it("are not asked about, and not listed as missing", () => {
    const left = ["functions.rules", "functions.data"];
    const all = play(fresh({ notApplicable: left }), () => "covered");
    for (const key of left) {
      expect(all.asked.map(({ item }) => item)).not.toContain(key);
      expect(openPoints(all).notDiscussed).not.toContain(key);
    }
  });
  it("names everything we never came to, so nothing is hidden", () => {
    const { notDiscussed } = openPoints(play(fresh(), () => "covered"));
    expect(notDiscussed).toContain("scope.excluded");
    // Only listened for, so it is never missing.
    expect(notDiscussed).not.toContain("scope.limits");
  });
});
