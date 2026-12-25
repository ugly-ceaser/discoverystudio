import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { cases } from "./cases";
import { brokenRules, fingerprint, runCase } from "./lab";
import type { Comparison, Report } from "./score";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("The lab must not touch the database");
  },
}));

describe("the lab", () => {
  // These replace AI by something that fails in a known way, so they cost nothing.
  it.each(cases.filter(({ ai }) => ai).map((one) => [one.id, one] as const))(
    "%s: the client still gets a fair question",
    async (_, one) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const { status, broken, missed } = await runCase(one, {});
      expect({ status, broken, missed }).toEqual({ status: "PASSED", broken: [], missed: [] });
    },
  );

  it("notices evidence that nobody said, and a line without any", () => {
    const one = cases.find(({ id }) => id === "chosen-idea")!;
    const line = { item: "functions.responses", classification: "INFERRED" as const };
    const quote = { response: "r1", kind: "written" as const, quote: "we fly drones" };
    const findings = [
      { ...line, statement: "Drones", evidence: [quote] },
      { ...line, statement: "Nothing", evidence: [] },
    ];
    const decided = { items: {}, learned: { findings, skips: [] }, next: null };
    expect(brokenRules(one, decided)).toEqual([
      'nobody said "we fly drones"',
      "no evidence: Nothing",
    ]);
  });

  it("has a different client or situation behind every case", () => {
    expect(new Set(cases.map(({ id }) => id)).size).toBe(cases.length);
    expect(new Set(cases.map(({ scenario }) => scenario)).size).toBe(cases.length);
  });
});

/** The release gate. CI needs no OpenAI key for it. */
describe("quality/report.json", () => {
  const file = "quality/report.json";
  it("was made with the prompts, models and cases of today, and allows a release", () => {
    expect(existsSync(file)).toBe(true);
    const report = JSON.parse(readFileSync(file, "utf8")) as Report & { comparison: Comparison };
    expect(
      report.fingerprint,
      "Prompts, models, cases or criteria changed. Run `npm run quality` with SAVE=1.",
    ).toBe(fingerprint());
    expect(report.comparison.blocks).toBe(false);
    expect(report.results.map(({ id }) => id)).toEqual(cases.map(({ id }) => id));
  });
});
