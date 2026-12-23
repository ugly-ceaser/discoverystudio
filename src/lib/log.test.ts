import { describe, expect, it } from "vitest";
import { redact } from "./log";

describe("redact", () => {
  it("hides secrets and client words at any depth", () => {
    expect(
      redact({ user: { password: "x" }, original_text: "our drivers", list: [{ apiKey: "k" }] }),
    ).toEqual({
      user: { password: "[redacted]" },
      original_text: "[redacted]",
      list: [{ apiKey: "[redacted]" }],
    });
  });

  it("keeps numeric token counts and ids", () => {
    expect(redact({ input_tokens: 420, session_id: "s1" })).toEqual({
      input_tokens: 420,
      session_id: "s1",
    });
  });

  it("does not leak values below the depth limit", () => {
    const deep = { a: { b: { c: { d: { e: { password: "x" } } } } } };
    expect(JSON.stringify(redact(deep))).not.toContain('"x"');
  });
});
