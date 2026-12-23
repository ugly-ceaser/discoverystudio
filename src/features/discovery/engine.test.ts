import { describe, expect, it } from "vitest";
import { bank } from "./bank";
import { canAnswerMore, findTopic, nextQuestion, topicProgress, type Asked } from "./engine";
import { topicGroups } from "./topics";

const session = (max = 30) => ({
  question_count: 0,
  max_questions: max,
  skipped_topics: [] as string[],
});

/** Repeatable random numbers, so a failure can be replayed from its seed. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("question bank", () => {
  it("covers every topic, in the order clients were shown", () => {
    const order = topicGroups.flatMap((group) => group.topics.map((topic) => topic.key));
    expect([...new Set(bank.map((question) => question.topic))]).toEqual(order);
  });
  it("has unique keys and fits the limits", () => {
    expect(new Set(bank.map((question) => question.key)).size).toBe(bank.length);
    expect(bank.length).toBeLessThanOrEqual(30);
    for (const { text, hint } of bank) {
      expect(text.length).toBeLessThanOrEqual(500);
      expect(hint?.length ?? 0).toBeLessThanOrEqual(500);
    }
  });
});

describe("discovery", () => {
  it("always ends, whatever the client does", () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const random = randomFrom(seed);
      const state = session(1 + Math.floor(random() * 30));
      const asked: Asked[] = [];
      let moves = 0;
      for (let next = nextQuestion(state, asked); next; next = nextQuestion(state, asked)) {
        expect(asked.some((question) => question.bank_key === next!.key)).toBe(false);
        const roll = random();
        asked.push({
          bank_key: next.key,
          topic: next.topic,
          status: roll < 0.6 ? "answered" : "skipped",
        });
        state.question_count++;
        if (roll > 0.8) state.skipped_topics.push(next.topic);
        // Coming back after skipping must not start an endless loop.
        if (random() < 0.1) state.skipped_topics = [];
        expect(++moves, `seed ${seed}`).toBeLessThanOrEqual(state.max_questions);
      }
    }
  });

  it("leaves out skipped topics, and offers them again later", () => {
    const state = { ...session(), question_count: 1, skipped_topics: ["business_context"] };
    const asked = [{ bank_key: "business_1", topic: "business_context", status: "skipped" }];
    expect(nextQuestion(state, asked)?.topic).toBe("users");
    const rest = bank
      .slice(2)
      .map((q) => ({ bank_key: q.key, topic: q.topic, status: "answered" }));
    expect(nextQuestion(state, [...asked, ...rest])).toBeNull();
    expect(canAnswerMore(state, [...asked, ...rest])).toBe(true);
  });

  it("stops at the question limit", () => {
    expect(nextQuestion({ ...session(5), question_count: 5 }, [])).toBeNull();
  });

  it("reports progress by topic", () => {
    const progress = topicProgress({ ...session(), skipped_topics: ["problem_goals"] }, [
      { bank_key: "business_1", topic: "business_context", status: "answered" },
      { bank_key: "business_2", topic: "business_context", status: "skipped" },
      { bank_key: "users_1", topic: "users", status: "open" },
      { bank_key: "problem_1", topic: "problem_goals", status: "skipped" },
    ]);
    expect(progress.slice(0, 4).map((topic) => topic.state)).toEqual([
      "done",
      "current",
      "skipped",
      "waiting",
    ]);
    expect(findTopic("users")?.group).toBe("Why you need it");
  });
});
