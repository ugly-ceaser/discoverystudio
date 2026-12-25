/** How results are scored and compared. Every number that is a choice stands at the top. */

export const CRITERIA_VERSION = 1;

/** What each dimension counts for in the score. Together they make 100. */
export const WEIGHTS = {
  groundedness: 30,
  relevance: 20,
  context: 15,
  usefulness: 15,
  novelty: 10,
  clarity: 10,
} as const;
export type Dimension = keyof typeof WEIGHTS;
export type Scores = Record<Dimension, number>;

export const POLICY = {
  /** The lowest score that passes, from 0 to 100. */
  pass: 75,
  /** Near the line, or when the judge is unsure, a person should look. */
  margin: 5,
  confidence: 0.6,
  /** AI answers differ a little each time. A smaller change means nothing. */
  noise: 5,
  /** How much slower or dearer than before is worth a warning. */
  slower: 1.3,
  dearer: 1.3,
};

export const STATUSES = ["PASSED", "FAILED", "NEEDS_HUMAN_REVIEW", "NOT_EVALUATED"] as const;
export type Status = (typeof STATUSES)[number];

export type Judgement = { scores: Scores; confidence: number; critical: string[]; why: string };

export const total = (scores: Scores) =>
  Math.round(
    Object.entries(WEIGHTS).reduce(
      (sum, [key, weight]) => sum + scores[key as Dimension] * weight,
      0,
    ) / 100,
  );

/** A high score never makes up for something critical, or for a rule that was broken. */
export function statusOf(
  failures: string[],
  judged: Judgement | null,
  needsJudge: boolean,
): Status {
  if (failures.length > 0 || (judged && judged.critical.length > 0)) return "FAILED";
  if (!judged) return needsJudge ? "NOT_EVALUATED" : "PASSED";
  const score = total(judged.scores);
  if (judged.confidence < POLICY.confidence || Math.abs(score - POLICY.pass) < POLICY.margin)
    return "NEEDS_HUMAN_REVIEW";
  return score >= POLICY.pass ? "PASSED" : "FAILED";
}

export type Result = {
  id: string;
  status: Status;
  /** Rules the backend guarantees, whatever AI says. One broken rule is a defect in our code. */
  broken: string[];
  /** What this case expects, and did not get. */
  missed: string[];
  /** How each try ended, when the first one failed and we looked again. */
  tries: Status[];
  judged: Judgement | null;
  score: number | null;
  /** Of what we expected it to point at, how much it did. */
  recall: number | null;
  ms: number;
  usd: number;
  calls: number;
  /** Why the backend turned down questions that AI drafted. */
  refused: string[];
  /** For people to read. The clients are made up, so nothing here is private. */
  output: { lines: string[]; next: string | null; source: string | null };
};
/**
 * AI does not answer the same way twice. A case that failed gets two more tries, and
 * fails when most of them do. Otherwise a person should look: it is never just passed.
 * A rule the backend guarantees gets no second chance.
 */
export async function withRetries(run: () => Promise<Result>): Promise<Result> {
  const first = await run();
  if (first.status !== "FAILED" || first.broken.length > 0) return first;
  const all = [first, await run(), await run()];
  const tries = all.map(({ status }) => status);
  const broken = all.find((one) => one.broken.length > 0);
  if (broken) return { ...broken, tries };
  const failed = tries.filter((status) => status === "FAILED").length;
  return { ...first, tries, status: failed > 1 ? "FAILED" : "NEEDS_HUMAN_REVIEW" };
}

export type Report = {
  /** Changes with every prompt, model, case, rule or weight. */
  fingerprint: string;
  at: string;
  settings: Record<string, string | number>;
  summary: ReturnType<typeof summarise>;
  results: Result[];
};

const mean = (values: number[]) =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const round = (value: number | null, digits = 0) =>
  value === null ? null : Number(value.toFixed(digits));

export function summarise(results: Result[]) {
  const judged = results.flatMap((result) => (result.judged ? [result.judged] : []));
  const count = (status: Status) => results.filter((result) => result.status === status).length;
  return {
    cases: results.length,
    passed: count("PASSED"),
    failed: count("FAILED"),
    review: count("NEEDS_HUMAN_REVIEW"),
    not_evaluated: count("NOT_EVALUATED"),
    broken_rules: results.reduce((sum, { broken }) => sum + broken.length, 0),
    score: round(mean(results.flatMap(({ score }) => score ?? []))),
    dimensions: Object.fromEntries(
      Object.keys(WEIGHTS).map((key) => [
        key,
        round(mean(judged.map(({ scores }) => scores[key as Dimension]))),
      ]),
    ) as Record<Dimension, number | null>,
    recall: round(mean(results.flatMap(({ recall }) => recall ?? [])), 2),
    ms: round(mean(results.map(({ ms }) => ms))),
    usd: round(
      results.reduce((sum, { usd }) => sum + usd, 0),
      5,
    ),
  };
}

export type Comparison = {
  verdict: "improved" | "regressed" | "slower" | "dearer" | "same" | "not_comparable";
  /** Whether this should stop a release. */
  blocks: boolean;
  reasons: string[];
};

/** Compares two runs of the same cases by the same criteria. Quality always comes first. */
export function compare(before: Report | null, now: Report): Comparison {
  const { summary } = now;
  const stops: string[] = [];
  if (summary.broken_rules > 0) stops.push(`${summary.broken_rules} rules broken`);
  if (summary.failed > 0) stops.push(`${summary.failed} cases failed`);
  if (summary.not_evaluated > 0) stops.push(`${summary.not_evaluated} cases not evaluated`);
  if (summary.score !== null && summary.score < POLICY.pass)
    stops.push(`the score is ${summary.score}, below ${POLICY.pass}`);
  const same = (key: string) => before?.settings[key] === now.settings[key];
  if (!before || !same("cases") || !same("criteria") || !same("judge"))
    return { verdict: "not_comparable", blocks: stops.length > 0, reasons: stops };

  const was = before.summary;
  const worse: string[] = [];
  const better: string[] = [];
  const look = (name: string, a: number | null, b: number | null) => {
    if (a === null || b === null) return;
    if (b - a <= -POLICY.noise) worse.push(`${name} fell from ${a} to ${b}`);
    if (b - a >= POLICY.noise) better.push(`${name} rose from ${a} to ${b}`);
  };
  look("the score", was.score, summary.score);
  for (const key of Object.keys(WEIGHTS) as Dimension[])
    look(key, was.dimensions[key], summary.dimensions[key]);
  if (stops.length > 0 || worse.length > 0)
    return { verdict: "regressed", blocks: true, reasons: [...stops, ...worse] };
  if (better.length > 0) return { verdict: "improved", blocks: false, reasons: better };
  if (was.ms && summary.ms && summary.ms > was.ms * POLICY.slower)
    return { verdict: "slower", blocks: false, reasons: [`from ${was.ms} to ${summary.ms} ms`] };
  if (was.usd && summary.usd && summary.usd > was.usd * POLICY.dearer)
    return { verdict: "dearer", blocks: false, reasons: [`from $${was.usd} to $${summary.usd}`] };
  return { verdict: "same", blocks: false, reasons: [] };
}
