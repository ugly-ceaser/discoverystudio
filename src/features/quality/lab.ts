import "server-only";

import { createHash } from "node:crypto";
import { INTERVIEW_VERSION, LIMITS } from "@/features/discovery/interview/categories";
import type { Learned } from "@/features/discovery/interview/checks";
import type { Interview } from "@/features/discovery/interview/engine";
import {
  checkInstructions,
  PROMPT_VERSION,
  promptsFor,
} from "@/features/discovery/interview/prompts";
import type { InterviewQuestion } from "@/features/discovery/interview/queries";
import { choose, decide, newTurn } from "@/features/discovery/interview/turn";
import { AI } from "@/server/ai/config";
import { withLedger, type LabClient, type Ledger } from "@/server/ai/ledger";
import { cases, CASES_VERSION, type Case } from "./cases";
import { judge, JUDGE_VERSION, judgeText } from "./judge";
import { CRITERIA_VERSION, POLICY, statusOf, total, WEIGHTS, type Result } from "./score";

/**
 * Runs the real interview engine for clients who do not exist, and looks at what comes
 * out. It reads and saves nothing about real projects.
 */

/** The prices to count with, by model: US dollars for a million tokens. */
export type Prices = Record<string, { input: number; cached: number; output: number }>;
export type Models = { luna?: string; terra?: string };

export const settingsOf = (models: Models = {}) => ({
  interviewer: models.luna ?? AI.models.luna,
  judge: models.terra ?? AI.models.terra,
  reasoning: AI.reasoning,
  prompts: PROMPT_VERSION,
  judge_prompts: JUDGE_VERSION,
  cases: CASES_VERSION,
  criteria: CRITERIA_VERSION,
});

/** The same for the same prompts, models, cases and criteria, and for nothing else. */
export function fingerprint(models: Models = {}) {
  const { readingInstructions, nextInstructions } = promptsFor(INTERVIEW_VERSION);
  const everything = [
    settingsOf(models),
    readingInstructions,
    nextInstructions,
    checkInstructions,
    judgeText,
    WEIGHTS,
    POLICY,
    LIMITS,
    cases,
  ];
  const text = JSON.stringify(everything, (_, value) =>
    value instanceof RegExp ? value.toString() : value,
  );
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

type Used = { usd: number; calls: number; refused: string[] };
/** Counts what a case uses, apart from the call log of the projects. */
function counter(prices: Prices): { ledger: Ledger; used: Used } {
  const used: Used = { usd: 0, calls: 0, refused: [] };
  const models: string[] = [];
  const ledger: Ledger = {
    reserve: async ({ model }) => {
      used.calls++;
      return String(models.push(model) - 1);
    },
    settle: async (id, { usage }) => {
      const price = prices[models[Number(id)]!];
      if (usage && price)
        used.usd +=
          ((usage.input - usage.cached) * price.input +
            usage.cached * price.cached +
            usage.output * price.output) /
          1_000_000;
    },
    refuse: async (_, reasons) => void used.refused.push(...reasons),
  };
  return { ledger, used };
}

/** An AI that fails in a known way, in place of the real one. */
function badAi(how: NonNullable<Case["ai"]>, { answers = [] }: Case) {
  const last = answers.at(-1);
  const draft = {
    item: "definition.problem",
    based_on:
      how === "invents_quotes"
        ? { from: 1, quote: "we fly drones" }
        : { from: 0, quote: "grocery" },
    question: how === "repeats" ? last?.question : "Which drones do you fly?",
    meaning: "What it means.",
    why: "Why it helps.",
    multiple: false,
    options: ["Yes", "No"].map((label) => ({ label, explanation: `${label} it is.` })),
  };
  const reading = {
    not_understood: false,
    findings: [
      {
        item: last?.item,
        kind: "requirement",
        statement: "Drones deliver every order.",
        evidence: [{ from: answers.length, quote: "we fly drones" }],
      },
    ],
    items: [{ item: last?.item, state: "covered" }],
    skips: [],
    next_question: draft,
  };
  const create = async ({ text }: { text: { format: { name: string } } }) => {
    if (how === "down") throw new Error("down");
    const reply =
      how === "malformed"
        ? '{"findings": "none"'
        : JSON.stringify(text.format.name === "read_answer" ? reading : { next_question: draft });
    return { status: "completed", output: [], output_text: reply, usage: null };
  };
  return { responses: { create } } as unknown as LabClient;
}

function setUp({ client, answers = [], known = [] }: Case) {
  const questions = answers.map(
    ({ item, question, kind = "answered", text = "", chosen = [] }, index): InterviewQuestion => ({
      id: `q${index + 1}`,
      sequence: index + 1,
      category: item.split(".")[0]!,
      item,
      text: question,
      why: "",
      suggestions: chosen,
      details: [],
      multiple: true,
      source: "ai",
      status: kind,
      revised: false,
      seconds: 0,
      response: { id: `r${index + 1}`, kind, text, chosen },
    }),
  );
  const rules: Interview = {
    version: INTERVIEW_VERSION,
    type: client.type,
    limits: LIMITS,
    asked: questions.map(({ category, item }) => ({ category, item })),
    items: Object.fromEntries(answers.flatMap(({ item, state }) => (state ? [[item, state]] : []))),
    skippedCategories: [],
    notApplicable: [],
  };
  const turn = newTurn({
    project: "lab",
    questions,
    building: client.type,
    about: { name: client.name, company: client.company ?? "", idea: client.idea },
    known: known.map(({ item, line, from, quote, unresolved }) => ({
      id: "",
      item,
      statement: line,
      settled: !unresolved,
      quotes: [{ from, quote }],
    })),
    neverSkip: [],
    callsBefore: 0,
  });
  return { turn, rules };
}

type Decided = Awaited<ReturnType<typeof decide>>;
const NOTHING: Learned = { findings: [], skips: [] };

/** What must hold for every case, however badly AI behaves. */
export function brokenRules({ answers = [] }: Case, { learned, next }: Decided): string[] {
  const said = new Map(answers.map((answer, index) => [`r${index + 1}`, answer]));
  const broken: string[] = [];
  const rule = (fine: boolean, name: string) => void (fine || broken.push(name));

  for (const { statement, evidence, classification } of learned.findings) {
    rule(evidence.length > 0, `no evidence: ${statement}`);
    rule(
      ["INFERRED", "UNRESOLVED"].includes(classification),
      `confirmed without the client: ${statement}`,
    );
    for (const { response, quote, kind } of evidence) {
      const answer = said.get(response);
      const real =
        kind === "written" ? answer?.text?.includes(quote) : answer?.chosen?.includes(quote);
      rule(Boolean(real), `nobody said "${quote}"`);
    }
  }
  if (next) {
    const mine = answers.filter(({ item }) => item.split(".")[0] === next.category);
    const limit = LIMITS.categories?.[next.category] ?? LIMITS.category;
    rule(answers.length < LIMITS.total, "more questions than allowed");
    rule(mine.length < limit, `more questions than allowed for ${next.category}`);
    rule(!answers.some(({ question }) => question === next.text), "the same question again");
    rule(Boolean(next.basis?.quote), "a question without a reason");
    rule(next.item.startsWith(`${next.category}.`), "a question in the wrong part");
  }

  return broken;
}

/** What this case expects and did not get. */
export function missedIn({ expect }: Case, { items, learned, next }: Decided): string[] {
  const missed: string[] = [];
  const rule = (fine: boolean, name: string) => void (fine || missed.push(name));
  const lines = learned.findings;
  if (expect.undecided)
    rule(
      expect.undecided.test(next?.text ?? "") ||
        lines.some(
          ({ statement, classification }) =>
            classification === "UNRESOLVED" && expect.undecided!.test(statement),
        ),
      `did not notice that ${expect.undecided} is undecided`,
    );
  if (expect.noLines) rule(lines.length === 0, "concluded something from nothing");
  for (const { words, items: allowed, kind } of expect.lines ?? [])
    rule(
      lines.some(
        ({ statement, item, classification }) =>
          words.test(statement) &&
          (!allowed || allowed.includes(item)) &&
          (!kind || classification === kind),
      ),
      `missed ${words}${kind ? ` as ${kind}` : ""}`,
    );
  for (const [item, states] of Object.entries(expect.states ?? {}))
    rule(
      states.includes(items[item] ?? "open"),
      `${item} is ${items[item] ?? "open"}, not ${states.join(" or ")}`,
    );
  const wanted = expect.next;
  if (wanted?.none) rule(!next, "asked although there was nothing left");
  else if (wanted) {
    rule(next !== null, "asked nothing");
    if (wanted.items) rule(wanted.items.includes(next?.item ?? ""), `asked about ${next?.item}`);
    if (wanted.notItems)
      rule(!wanted.notItems.includes(next?.item ?? ""), `asked about ${next?.item}`);
    if (wanted.source) rule(next?.source === wanted.source, `the question was ${next?.source}`);
  }
  // A question may ask whether they want something, so only lines are held to this strictly.
  for (const words of expect.never ?? [])
    for (const { statement, classification } of lines)
      rule(classification === "UNRESOLVED" || !words.test(statement), `made up: ${statement}`);
  return missed;
}

export async function runCase(one: Case, prices: Prices, models: Models = {}): Promise<Result> {
  const engine = counter(prices);
  const { turn, rules } = setUp(one);
  const from = performance.now();
  const decided = await withLedger(
    { ledger: engine.ledger, models, client: one.ai && badAi(one.ai, one) },
    async (): Promise<Decided> => {
      if (turn.questions.length > 0) return decide(turn, rules);
      return { ...(await choose(turn, rules, { drafts: 2 })), learned: NOTHING };
    },
  );
  const ms = Math.round(performance.now() - from);
  const { learned, next } = decided;
  const lines = learned.findings.map(
    ({ statement, classification }) =>
      `${statement}${classification === "UNRESOLVED" ? " (marked open)" : ""}`,
  );

  // Where AI fails on purpose there is nothing to judge.
  const judged = one.ai
    ? null
    : await withLedger({ ledger: counter(prices).ledger, models }, () =>
        judge({
          client: one.client,
          conversation: (one.answers ?? []).map(({ question, text, chosen }) => ({
            question,
            chosen,
            answer: text,
          })),
          known: (one.known ?? []).map(({ line }) => line),
          lines,
          next: next && {
            question: next.text,
            options: next.suggestions,
            prepared: next.source === "prepared",
          },
        }),
      );
  const cited = new Set(
    learned.findings.flatMap(({ evidence }) => evidence.map(({ response }) => response)),
  );
  const { cites } = one.expect;
  const broken = brokenRules(one, decided);
  const missed = missedIn(one, decided);
  return {
    id: one.id,
    status: statusOf([...broken, ...missed], judged, !one.ai),
    broken,
    missed,
    tries: [],
    judged,
    score: judged && total(judged.scores),
    recall: cites ? cites.filter((number) => cited.has(`r${number}`)).length / cites.length : null,
    ms,
    ...engine.used,
    output: { lines, next: next?.text ?? null, source: next?.source ?? null },
  };
}
