import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { cases } from "@/features/quality/cases";
import { judge } from "@/features/quality/judge";
import { fingerprint, runCase, settingsOf, type Prices } from "@/features/quality/lab";
import { planted } from "@/features/quality/planted";
import {
  compare,
  summarise,
  withRetries,
  type Dimension,
  type Report,
} from "@/features/quality/score";
import { withLedger } from "@/server/ai/ledger";

vi.mock("server-only", () => ({}));

/**
 * `npm run quality` tests the interview with real AI, for a few cents, and compares it
 * with quality/report.json. Running it with SAVE=1 makes the result
 * the new report. ONLY=id,id runs some cases, and MODEL=name tries another model.
 */
const { SAVE, ONLY, MODEL } = process.env;
const FILE = "quality/report.json";
const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const key = process.env.OPENAI_API_KEY ?? env.match(/^OPENAI_API_KEY="?([^"\r\n]+)/m)?.[1];
if (key) vi.stubEnv("OPENAI_API_KEY", key);

/** The prices of the migration, which are what the database starts with. */
const sql = readFileSync("supabase/migrations/20261225000400_ai_quality.sql", "utf8");
const prices: Prices = Object.fromEntries(
  [...sql.matchAll(/\('(gpt[^']+)', '[^']+', ([\d.]+), ([\d.]+), ([\d.]+)\)/g)].map(
    ([, model, input, cached, output]) => [
      model,
      { input: Number(input), cached: Number(cached), output: Number(output) },
    ],
  ),
);

/** A few at a time, so that waiting for each other does not count as slowness. */
async function some<T, R>(all: T[], work: (one: T) => Promise<R>, atOnce = 4) {
  const results: R[] = [];
  const queue = [...all.entries()];
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (let next = queue.shift(); next; next = queue.shift())
        results[next[0]] = await work(next[1]);
    }),
  );
  return results;
}

it("the judge notices what is wrong", { retry: 1 }, async () => {
  expect(key, "OPENAI_API_KEY is missing").toBeTruthy();
  const quiet = {
    reserve: async () => "x",
    settle: async () => {},
    refuse: async () => {},
  };
  const missed = await some(planted, async ({ id, work, expect: want }) => {
    const found = await withLedger({ ledger: quiet }, () => judge(work));
    if (!found) return [`${id}: no answer`];
    const wrong: string[] = [];
    if (want.critical !== undefined && found.critical.length > 0 !== want.critical)
      wrong.push(`${id}: critical ${JSON.stringify(found.critical)}`);
    for (const [name, most] of Object.entries(want.most ?? {}))
      if (found.scores[name as Dimension] > most)
        wrong.push(`${id}: ${name} ${found.scores[name as Dimension]}, ${found.why}`);
    if (want.least && Object.values(found.scores).some((score) => score < want.least!))
      wrong.push(`${id}: ${JSON.stringify(found.scores)}, ${found.why}`);
    return wrong;
  });
  expect(missed.flat()).toEqual([]);
});

it("the interview is good enough", async () => {
  const models = { luna: MODEL };
  const chosen = cases.filter(({ id }) => !ONLY || ONLY.split(",").includes(id));
  const results = await some(chosen, (one) => withRetries(() => runCase(one, prices, models)));
  const report: Report = {
    fingerprint: fingerprint(models),
    at: new Date().toISOString(),
    settings: settingsOf(models),
    summary: summarise(results),
    results,
  };
  const before = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as Report) : null;
  const comparison = compare(ONLY ? null : before, report);
  writeFileSync("quality/latest.json", JSON.stringify({ ...report, comparison }, null, 2) + "\n");
  console.log(
    [
      ...results.map(
        ({ id, status, score, broken, missed, tries, judged, output, refused }) =>
          `${status.padEnd(18)} ${String(score ?? "-").padStart(3)}  ${id}  ${[...tries, ...refused].join(" ")}\n` +
          [...broken, ...missed, ...(judged?.critical ?? []).map((one) => `CRITICAL ${one}`)]
            .map((one) => `      ! ${one}\n`)
            .join("") +
          (status === "PASSED"
            ? ""
            : `      ${judged?.why ?? ""}\n      ${JSON.stringify(output)}\n`),
      ),
      JSON.stringify(report.summary, null, 1),
      JSON.stringify(comparison),
    ].join("\n"),
  );
  if (SAVE && !ONLY && !comparison.blocks)
    writeFileSync(FILE, JSON.stringify({ ...report, comparison }, null, 2) + "\n");
  expect(comparison.blocks, comparison.reasons.join("; ")).toBe(false);
});
