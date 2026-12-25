import { describe, expect, it } from "vitest";
import { categoriesFor, categoryLimit, findCategory, type Limits } from "./categories";
import {
  categoryState,
  extraLimits,
  ITEM_STATES,
  nextTarget,
  openPoints,
  preparedQuestion,
  reopened,
  mayUsePrepared,
  stateAfter,
  stateFromResponses,
  targets,
  type Interview,
  type ItemState,
} from "./engine";

/** What sessions of version 3 began with, and keep. */
const LIMITS: Limits = {
  total: 40,
  category: 5,
  categories: { functionality: 8 },
  clarifications: 2,
};
const categories = categoriesFor(3);

const fresh = (change: Partial<Interview> = {}): Interview => ({
  version: 3,
  type: "web_app",
  limits: LIMITS,
  asked: [],
  items: {},
  skippedCategories: [],
  notApplicable: [],
  ...change,
});
const ask = (category: string, ...items: string[]) =>
  items.map((item) => ({ category, item: `${category}.${item}` }));

/** Repeatable random numbers, so a failure can be replayed from its seed. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Plays an interview, letting `judge` decide how each answer turned out. */
function play(interview: Interview, judge: (item: string) => ItemState) {
  for (let next = nextTarget(interview); next; next = nextTarget(interview)) {
    interview.asked.push({ category: next.category, item: next.item });
    interview.items[next.item] = judge(next.item);
    expect(interview.asked.length).toBeLessThanOrEqual(LIMITS.total);
  }
  return interview;
}

describe("the checklist", () => {
  const items = categories.flatMap((category) => category.items);
  it("has 12 categories with unique items", () => {
    expect(categories).toHaveLength(12);
    expect(new Set(items.map(({ key }) => key)).size).toBe(items.length);
    for (const { key, items } of categories)
      for (const item of items) expect(item.key.startsWith(`${key}.`)).toBe(true);
  });
  it("can ask about everything it must learn, without AI", () => {
    for (const item of items) {
      if (item.must) expect(item.question, item.key).toBeDefined();
      if (!item.question) continue;
      const { text, why, suggestions, details } = item.question;
      expect(text.length).toBeLessThanOrEqual(200);
      expect(text.match(/\?/g), item.key).toHaveLength(1);
      expect(why.length).toBeLessThanOrEqual(300);
      // What the question means, then why we ask.
      expect(why.match(/[.!?](\s|$)/g)!.length, item.key).toBeGreaterThanOrEqual(2);
      expect(details).toHaveLength(suggestions.length);
      for (const detail of details) expect(detail, item.key).toMatch(/^.{10,120}\.$/);
      expect(suggestions.length).toBeGreaterThanOrEqual(3);
      expect(suggestions.length).toBeLessThanOrEqual(5);
      expect(new Set(suggestions).size).toBe(suggestions.length);
      for (const suggestion of suggestions) expect(suggestion.length).toBeLessThanOrEqual(80);
    }
  });
  it.each(["website", "web_app", "mobile_app", "not_sure"])(
    "asks everything that fits a %s, within the limits",
    (type) => {
      const wanted = items.filter(
        ({ question, types }) => question && (!types || types.some((one) => one === type)),
      );
      const { asked } = play(fresh({ type }), () => "covered");
      expect(asked.map(({ item }) => item).sort()).toEqual(wanted.map(({ key }) => key).sort());
    },
  );
  it("asks about phones only for an app, and about pages only for a website", () => {
    const asked = (type: string) =>
      play(fresh({ type }), () => "covered").asked.map(({ item }) => item);
    expect(asked("mobile_app")).toContain("experience.phones");
    expect(asked("mobile_app")).not.toContain("content.pages");
    expect(asked("website")).toContain("content.pages");
    expect(asked("website")).not.toContain("experience.phones");
  });
  it("keeps the 27 questions of a session that began with version 2", () => {
    const { asked } = play(fresh({ version: 2 }), () => "covered");
    expect(asked).toHaveLength(27);
    expect(asked.map(({ item }) => item)).not.toContain("goals.measure");
    expect(openPoints(fresh({ version: 2 })).notDiscussed).not.toContain("goals.measure");
  });
  it.each(["website", "web_app", "mobile_app"])(
    "learns everything essential about a %s, even when no answer is clear",
    (type) => {
      const interview = play(fresh({ type }), () => "unclear");
      expect(openPoints(interview).notDiscussed).toEqual([]);
    },
  );
});

describe("limits", () => {
  it("hold in 2,000 random interviews, and every one ends", () => {
    // Plain checks, because this many calls to `expect` take seconds.
    const broken: string[] = [];
    for (let seed = 1; seed <= 2000; seed++) {
      const random = randomFrom(seed);
      const interview = fresh({ limits: { ...LIMITS, total: 1 + Math.floor(random() * 40) } });
      const rule = (holds: boolean, name: string) => holds || broken.push(`seed ${seed}: ${name}`);
      let moves = 0;
      for (let next = nextTarget(interview); next; next = nextTarget(interview)) {
        rule(!interview.skippedCategories.includes(next.category), "asked in a skipped category");
        interview.asked.push({ category: next.category, item: next.item });
        // Any item may change, as one answer can cover or contradict others.
        for (const { items } of categories)
          for (const { key } of items)
            if (key === next.item || random() < 0.05)
              interview.items[key] = ITEM_STATES[Math.floor(random() * ITEM_STATES.length)]!;
        if (random() < 0.05) interview.skippedCategories.push(next.category);
        if (random() < 0.05) interview.skippedCategories = []; // They came back for more.

        const mine = interview.asked.filter(({ category }) => category === next!.category);
        const last = interview.asked.at(-1)!.item;
        const run =
          interview.asked.length - 1 - interview.asked.findLastIndex((q) => q.item !== last);
        rule(run <= 3, "more than two follow-ups in a row");
        const repeats = mine.length - new Set(mine.map(({ item }) => item)).size;
        rule(mine.length <= categoryLimit(LIMITS, next.category), "category limit");
        rule(repeats <= LIMITS.clarifications, "clarification limit");
        if (++moves > interview.limits.total) {
          rule(false, "did not end");
          break;
        }
      }
      rule(moves > 0, "asked nothing");
    }
    expect(broken).toEqual([]);
  });

  it("reach every category, even when no answer is ever clear", () => {
    const { asked } = play(fresh(), () => "unclear");
    expect(new Set(asked.map(({ category }) => category)).size).toBe(12);
  });

  it("keep room for later categories when questions are short", () => {
    const { asked } = play(fresh({ limits: { ...LIMITS, total: 12 } }), () => "unclear");
    expect(asked.map(({ category }) => category)).toEqual(categories.map(({ key }) => key));
  });

  it("allow two clarifications, then move on", () => {
    const asked = ask("business", "what", "what", "what");
    const next = nextTarget(fresh({ asked, items: { "business.what": "unclear" } }));
    expect(next).toEqual({
      category: "business",
      item: "business.why_now",
      clarification: false,
    });
  });
});

describe("choosing a question", () => {
  it("clarifies before it moves on, and offers both", () => {
    const interview = fresh({
      asked: ask("business", "what"),
      items: { "business.what": "partly" },
    });
    expect(targets(interview)).toEqual({
      stay: { category: "business", item: "business.what", clarification: true },
      move: { category: "audience", item: "audience.who", clarification: false },
    });
  });

  it("never asks for what the client already told us", () => {
    const interview = fresh({ items: { "business.what": "covered", "audience.who": "covered" } });
    const { asked } = play(interview, () => "covered");
    expect(asked.map(({ item }) => item)).not.toContain("business.what");
    expect(asked.map(({ item }) => item)).not.toContain("audience.who");
  });

  it.each(["unsure", "not_applicable", "skipped", "answered", "unresolved"] as const)(
    "does not ask again after %s",
    (state) => {
      const { asked } = play(fresh(), () => state);
      expect(new Set(asked.map(({ item }) => item)).size).toBe(asked.length);
    },
  );

  it("leaves out skipped categories and those that do not apply", () => {
    const interview = fresh({ skippedCategories: ["design"], notApplicable: ["payments"] });
    const asked = play(interview, () => "covered").asked.map(({ category }) => category);
    expect(asked).not.toContain("design");
    expect(asked).not.toContain("payments");
  });

  it("always has a prepared question", () => {
    for (const { item } of play(fresh(), () => "unclear").asked)
      expect(preparedQuestion({ item }).text).toBeTruthy();
  });
});

describe("category states", () => {
  const payments = findCategory("payments")!;
  const state = (taken: ItemState, services: ItemState, confirmed?: string[]) =>
    categoryState(
      fresh({ items: { "payments.taken": taken, "payments.services": services } }),
      payments,
      confirmed,
    );

  it("starts unexplored", () => {
    expect(categoryState(fresh(), payments)).toBe("NOT_EXPLORED");
  });
  it("does not treat an answer as enough until it has been judged", () => {
    expect(state("answered", "answered")).toBe("IN_PROGRESS");
    expect(state("covered", "covered")).toBe("SUFFICIENT");
  });
  it("keeps unsure, not applicable and unanswered apart", () => {
    expect(state("unsure", "covered")).toBe("NEEDS_CLARIFICATION");
    expect(state("not_applicable", "covered")).toBe("SUFFICIENT");
    expect(state("not_applicable", "not_applicable")).toBe("NOT_APPLICABLE");
    expect(state("skipped", "covered")).toBe("IN_PROGRESS");
  });
  it("is confirmed only by the client's approval", () => {
    expect(state("covered", "covered", ["payments"])).toBe("CONFIRMED");
  });
});

it("lists what is still open, without the things that do not apply", () => {
  const points = openPoints(
    fresh({
      items: {
        "business.what": "covered",
        "business.why_now": "unsure",
        "audience.who": "conflict",
        "audience.needs": "skipped",
        "goals.problem": "not_applicable",
      },
      notApplicable: ["payments"],
    }),
  );
  expect(points.unsure).toEqual(["business.why_now"]);
  expect(points.unclear).toEqual(["audience.who"]);
  expect(points.notDiscussed).toContain("audience.needs");
  expect(points.notDiscussed).toContain("goals.result");
  expect(points.notDiscussed).not.toContain("goals.problem");
  expect(points.notDiscussed).not.toContain("payments.taken");
});

describe("responses before AI has judged them", () => {
  it("does not ask a third time when a follow-up is skipped", () => {
    expect(stateAfter("skipped")).toBe("skipped");
    expect(stateAfter("skipped", "partly")).toBe("unresolved");
    expect(stateAfter("skipped", "covered")).toBe("covered");
    expect(stateAfter("unsure", "partly")).toBe("unsure");
    expect(stateAfter("not_applicable", "partly")).toBe("not_applicable");
  });
  it("repeats a prepared question only when the client never answered it", () => {
    const target = { category: "business", item: "business.what", clarification: true };
    expect(mayUsePrepared(fresh({ items: { "business.what": "partly" } }), target)).toBe(false);
    expect(mayUsePrepared(fresh({ items: { "business.what": "open" } }), target)).toBe(true);
    expect(mayUsePrepared(fresh(), { ...target, clarification: false })).toBe(true);
  });
  it("keeps the newest one, but a later skip does not undo an answer", () => {
    expect(stateFromResponses([])).toBe("open");
    expect(stateFromResponses(["skipped"])).toBe("skipped");
    expect(stateFromResponses(["answered", "skipped"])).toBe("answered");
    expect(stateFromResponses(["answered", "unsure"])).toBe("unsure");
    expect(stateFromResponses(["not_applicable"])).toBe("not_applicable");
  });
  it("offers skipped things again when the client comes back, and nothing else", () => {
    const items = { "business.what": "skipped", "business.why_now": "unsure" } as const;
    const again = reopened(fresh({ items, skippedCategories: ["design"] }));
    expect(again.items).toEqual({ "business.what": "open", "business.why_now": "unsure" });
    expect(again.skippedCategories).toEqual([]);
  });
});

describe("an interview that an admin reopened", () => {
  it("asks at most 5 more questions, also in topics that were full", () => {
    const [category] = categories;
    const full: Interview = fresh({
      limits: { ...LIMITS, total: 5, category: 5 },
      asked: ask(category!.key, "what", "why_now", "what", "why_now", "people"),
      items: { [`${category!.key}.what`]: "unclear" },
      notApplicable: categories.slice(1).map(({ key }) => key),
    });
    expect(nextTarget(full)).toBeNull();
    const more = { ...full, limits: extraLimits(full.limits) };
    expect(more.limits.total).toBe(10);
    expect(more.limits.categories.functionality).toBe(LIMITS.categories.functionality! + 2);
    expect(nextTarget(more)).toMatchObject({ item: `${category!.key}.what`, clarification: true });
  });
});
