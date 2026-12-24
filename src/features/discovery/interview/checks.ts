import { categories, findCategory } from "./categories";
import type { Interview, ItemState, ResponseKind, Target } from "./engine";
import type { Draft, Reading } from "./prompts";

/** Everything AI returns goes through here. Nothing in this file trusts it. */

export type Said = { id: string; text: string; chosen: string[] };
export type Evidence = { response: string; kind: "written" | "chosen"; quote: string };
export type Finding = {
  item: string;
  classification: "INFERRED" | "UNRESOLVED";
  statement: string;
  evidence: Evidence[];
};
export type Skip = { category: string; reason: string; kind: "written" | "chosen"; quote: string };
export type Learned = { findings: Finding[]; skips: Skip[] };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The client's own words that match a quote, exactly as they wrote them, or null.
 * Only spacing, capitals and the style of quotes and dashes may differ.
 */
export function findQuote(text: string, quote: string): string | null {
  const wanted = quote.trim();
  if ((wanted.match(/[\p{L}\p{N}]/gu) ?? []).length < 2) return null;
  const pattern = escape(wanted)
    .replace(/['’‘]/g, "['’‘]")
    .replace(/["“”]/g, '["“”]')
    .replace(/[-–—]/g, "[-–—]")
    .replace(/\s+/g, "\\s+");
  const edge = "[\\p{L}\\p{N}]";
  return text.match(new RegExp(`(?<!${edge})${pattern}(?!${edge})`, "iu"))?.[0] ?? null;
}

function evidenceIn(said: Said | undefined, quote: string): Evidence | null {
  if (!said) return null;
  const words = findQuote(said.text, quote);
  if (words) return { response: said.id, kind: "written", quote: words };
  const option = said.chosen.find((label) => label.toLowerCase() === quote.trim().toLowerCase());
  return option ? { response: said.id, kind: "chosen", quote: option } : null;
}

const WORST_FIRST = ["conflict", "unclear", "partly", "covered"] as const;

/**
 * What we accept from one reading of a response. `interview` already has the state
 * that the response itself gave to its item.
 */
export function learn(
  reading: Reading,
  {
    interview,
    said,
    current,
    neverSkip,
  }: {
    interview: Interview;
    /** Every current response, by the number of its question. */
    said: Map<number, Said>;
    current: { sequence: number; item: string; kind: ResponseKind };
    /** Categories the client wants to discuss, whatever AI thinks. */
    neverSkip: string[];
  },
): { items: Record<string, ItemState>; learned: Learned } {
  const now = said.get(current.sequence);
  const findings: Finding[] = [];
  for (const { item, kind, statement, evidence } of reading.findings.slice(0, 12)) {
    const real = evidence
      .slice(0, 6)
      .flatMap(({ from, quote }) => evidenceIn(said.get(from), quote) ?? []);
    const text = statement.trim();
    if (!text || text.length > 500 || !real.some(({ response }) => response === now?.id)) continue;
    // Two sides are needed to contradict each other.
    if (kind === "conflict" && real.length < 2) continue;
    findings.push({
      item,
      classification: kind === "requirement" ? "INFERRED" : "UNRESOLVED",
      statement: text,
      evidence: real,
    });
  }

  const has = (item: string, classification: Finding["classification"]) =>
    findings.some((finding) => finding.item === item && finding.classification === classification);
  const items: Record<string, ItemState> = {};
  const states = Map.groupBy(reading.items, ({ item }) => item);
  for (const [item, judged] of states) {
    const state = WORST_FIRST.find((worst) => judged.some((one) => one.state === worst))!;
    const before = interview.items[item] ?? "open";
    if (item === current.item) {
      // What the client said about their own answer stands: unsure is unsure.
      if (current.kind !== "answered") continue;
      if (state !== "covered" || has(item, "INFERRED")) items[item] = state;
    } else if (before === "not_applicable") {
      continue;
    } else if (state === "conflict") {
      if (has(item, "UNRESOLVED")) items[item] = state;
    } else if (state === "covered" && before !== "covered" && has(item, "INFERRED")) {
      items[item] = state;
    }
  }

  const skips: Skip[] = [];
  for (const { category, reason, quote } of reading.skips) {
    const proof = evidenceIn(now, quote);
    const text = reason.trim();
    if (
      proof &&
      text &&
      text.length <= 300 &&
      findCategory(category)?.canSkip &&
      !neverSkip.includes(category) &&
      !interview.skippedCategories.includes(category) &&
      !interview.notApplicable.includes(category) &&
      !interview.asked.some((question) => question.category === category) &&
      !skips.some((skip) => skip.category === category)
    )
      skips.push({ category, reason: text, kind: proof.kind, quote: proof.quote });
  }
  return { items, learned: { findings, skips } };
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const OUR_OWN_OPTIONS =
  /^(other|others|something else.*|(i have )?(another|other) reasons?|none of (these|the above)|(i am|i m|im)? ?(not sure|unsure)( yet)?|i don t know|this doesn t apply|not applicable|skip)$/;

/** Tidies a draft. The page always adds its own ways to say "something else" or "not sure". */
export function toQuestion(draft: Draft) {
  const options = draft.options
    .map(({ label, explanation }) => ({ label: label.trim(), explanation: explanation.trim() }))
    .filter(({ label }) => !OUR_OWN_OPTIONS.test(plain(label)));
  return {
    item: draft.item,
    text: draft.question.trim(),
    why: [draft.meaning.trim(), draft.why.trim()].join(" "),
    suggestions: options.map(({ label }) => label),
    details: options.map(({ explanation }) => explanation),
    multiple: draft.multiple,
  };
}

/** Why a draft cannot be shown, as far as code can tell. Empty when it is fine so far. */
export function draftProblems(draft: Draft, target: Target, earlier: string[]): string[] {
  const { text, why, suggestions, details } = toQuestion(draft);
  const problems: string[] = [];
  if (draft.item !== target.item) problems.push("wrong_item");
  if (!text || text.length > 200 || text.match(/\?/g)?.length !== 1)
    problems.push("not_one_question");
  if (!draft.meaning.trim() || !draft.why.trim() || why.length > 400)
    problems.push("no_explanation");
  const labels = suggestions.map(plain);
  if (
    suggestions.length < 2 ||
    suggestions.length > 5 ||
    labels.some((label) => !label) ||
    suggestions.some((label) => label.length > 80) ||
    details.some((detail) => !detail || detail.length > 200) ||
    new Set(labels).size !== labels.length
  )
    problems.push("bad_options");
  if (/https?:|www\.|[<>]/i.test([text, why, ...suggestions, ...details].join(" ")))
    problems.push("unsafe_text");
  if (earlier.some((other) => plain(other) === plain(text))) problems.push("repeated_wording");
  return problems;
}

export const titleOf = (item: string) =>
  categories.flatMap(({ items }) => items).find(({ key }) => key === item)?.title ?? item;
