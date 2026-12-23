import { describe, expect, it } from "vitest";
import { splitEvidence } from "./evidence-text";

describe("splitEvidence", () => {
  it("keeps the original text intact around the match", () => {
    const text = "We need tracking, urgently.";
    const parts = splitEvidence(text, 3, 16);
    expect(parts?.match).toBe("need tracking");
    expect(`${parts?.before}${parts?.match}${parts?.after}`).toBe(text);
  });

  it.each([
    [-1, 2],
    [2, 2],
    [3, 1],
    [0, 99],
    [0.5, 2],
    [NaN, 2],
  ])("never highlights an invalid range (%s to %s)", (start, end) => {
    expect(splitEvidence("short", start, end)).toBeNull();
  });
});
