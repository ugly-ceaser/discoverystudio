import { describe, expect, it, vi } from "vitest";
import { checkSuggestions } from "./suggestions";

vi.mock("server-only", () => ({}));

const lines = [
  { id: "a", statement: "Bookings close 24 hours before" },
  { id: "b", statement: "Patients book" },
];
const draft = (change = {}) => ({
  section: "testing",
  title: "Trying it out",
  statement: "Two people try it.",
  means: "You will need an afternoon.",
  based_on: [1],
  ...change,
});
const check = (
  drafts: ReturnType<typeof draft>[],
  existing: { section: string; title: string }[] = [],
) => checkSuggestions(drafts, "build", "website", lines, existing);

describe("checkSuggestions", () => {
  it("ties each suggestion to the approved lines it follows from", () => {
    expect(check([draft({ based_on: [2, 2, 9] })])).toEqual([draft({ based_on: ["b"] })]);
  });

  it("drops what follows from nothing, or belongs somewhere else", () => {
    expect(check([draft({ based_on: [] }), draft({ based_on: [7] })])).toEqual([]);
    expect(check([draft({ section: "security" }), draft({ section: "budget" })])).toEqual([]);
    // A section for another kind of product.
    expect(checkSuggestions([draft({ section: "stores" })], "how", "website", lines, [])).toEqual(
      [],
    );
  });

  it("drops links, empty texts and texts that are too long", () => {
    for (const change of [
      { statement: "See https://example.com" },
      { means: " " },
      { title: "x".repeat(121) },
      { statement: "x".repeat(1_001) },
    ])
      expect(check([draft(change)])).toEqual([]);
  });

  it("drops a figure for a promise that nobody made", () => {
    expect(check([draft({ statement: "Pages open within 2 seconds." })])).toEqual([]);
    expect(check([draft({ statement: "Nobody can book in the last 24 hours." })])).toHaveLength(1);
  });

  it("never repeats one the client has seen, nor goes past the most for a section", () => {
    expect(check([draft()], [{ section: "testing", title: "Trying it  out!" }])).toEqual([]);
    expect(check(["One", "Two", "Three"].map((title) => draft({ title })))).toHaveLength(1);
    expect(
      check(
        [draft()],
        [
          { section: "testing", title: "One" },
          { section: "testing", title: "Two" },
        ],
      ),
    ).toEqual([]);
  });
});
