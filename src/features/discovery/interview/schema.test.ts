import { describe, expect, it } from "vitest";
import { responseSchema } from "./schema";

const id = "00000000-0000-4000-8000-000000000001";
const parse = (change: object) =>
  responseSchema.safeParse({ question: id, key: id, kind: "answered", ...change });

describe("a response", () => {
  it.each([
    ["a choice", { chosen: ["Yes"] }, true],
    ["words", { text: "Mine" }, true],
    ["both", { chosen: ["Yes"], text: "Mine" }, true],
    ["neither", {}, false],
    ["only spaces", { text: "   " }, false],
    ["unsure", { kind: "unsure" }, true],
  ])("with %s", (_, change, ok) => expect(parse(change).success).toBe(ok));

  it("drops choices from anything but an answer, and keeps the words", () => {
    const { data } = parse({ kind: "unsure", chosen: ["No"], text: "Maybe later" });
    expect(data).toMatchObject({ kind: "unsure", chosen: [], text: "Maybe later" });
  });
});
