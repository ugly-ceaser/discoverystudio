import { describe, expect, it, vi } from "vitest";
import { checkSummary, oldTopicsOf, topicsOf, type SummaryTopic } from "./summary";

vi.mock("server-only", () => ({}));

const topics: SummaryTopic[] = [
  { key: "business", title: "Business overview", facts: ["The clinic opens at 9."] },
  { key: "goals", title: "Goals", facts: ["Fewer calls."] },
];
const good = {
  intro: "Smile is an app.",
  paragraphs: [
    { topic: "goals", text: "It will cut calls." },
    { topic: "business", text: "The clinic opens at 9." },
    { topic: "invented", text: "Extra." },
  ],
};

describe("checkSummary", () => {
  it("keeps known topics, in our order", () => {
    expect(checkSummary(good, topics, "")?.paragraphs.map(({ key }) => key)).toEqual([
      "business",
      "goals",
    ]);
  });
  it("refuses a missing topic, a link and a number nobody gave", () => {
    const change = (text: string) => ({
      ...good,
      paragraphs: [good.paragraphs[1]!, { topic: "goals", text }],
    });
    expect(checkSummary({ ...good, paragraphs: [] }, topics, "")).toBeNull();
    for (const text of ["See www.example.com", "It will cut 50 calls."])
      expect(checkSummary(change(text), topics, "")).toBeNull();
    expect(checkSummary(change("It will cut 50 calls."), topics, "50 calls a day")).not.toBeNull();
    // Nothing to say about a topic is fine. Nothing at all is not.
    expect(checkSummary(change(""), topics, "")?.paragraphs).toHaveLength(1);
    expect(checkSummary({ ...good, intro: "Ready in 3 days." }, topics, "")).toBeNull();
  });
});

it("leaves out topics without facts", () => {
  expect(topicsOf([{ key: "design", title: "Design", lines: [] }])).toEqual([]);
  expect(oldTopicsOf([])).toEqual([]);
});
