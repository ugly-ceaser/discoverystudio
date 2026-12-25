import "server-only";

import type { z } from "zod";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { askAi, type AiRequest, type AiResult } from "@/server/ai/ask";
import { ledger } from "@/server/ai/ledger";
import { fellBack, step, traced } from "@/server/ai/trace";
import {
  findCategory,
  findItem,
  INTERVIEW_VERSION,
  LIMITS,
  skippable,
  titleOf,
} from "./categories";
import {
  basisIn,
  draftProblems,
  learn,
  toQuestion,
  type About,
  type Basis,
  type Learned,
  type Said,
} from "./checks";
import {
  mayUsePrepared,
  NEEDS_MORE,
  nextTarget,
  preparedQuestion,
  reopened,
  stateAfter,
  stateFromResponses,
  type Interview,
  type ItemState,
  type Target,
} from "./engine";
import {
  checkInstructions,
  checkSchema,
  PROMPT_VERSION,
  promptsFor,
  skipInstructions,
  skipSchema,
  type Draft,
} from "./prompts";
import type { InterviewQuestion, LoadedInterview } from "./queries";

/** All the AI work of one turn. It must end well before another page may claim the turn (45 seconds). */
const TURN_MS = 30_000;
/** Drafts for one question, counting every request that could have produced one. */
const MAX_DRAFTS = 2;
const NOTHING: Learned = { findings: [], skips: [] };

function check(what: string, { error }: { error: { message: string } | null }) {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
}

type Next = ReturnType<typeof preparedQuestion> & {
  category: string;
  item: string;
  source: "ai" | "prepared";
  basis: Basis;
};
/** Our own question, about the project by the name the client gave it. */
const prepared = ({ category, item }: Target, { name, idea }: About): Next => ({
  category,
  item,
  ...preparedQuestion({ item }, name),
  source: "prepared",
  basis: name ? { kind: "name", quote: name } : { kind: "idea", quote: idea },
});

/** Every item the client has responded to, going by their newest words. */
export function itemStates(questions: InterviewQuestion[]) {
  const kinds = Map.groupBy(
    questions.filter(({ response }) => response),
    ({ item }) => item,
  );
  return Object.fromEntries(
    [...kinds].map(([item, mine]) => [
      item,
      stateFromResponses(mine.map(({ response }) => response!.kind)),
    ]),
  );
}

export type Known = {
  /** Empty for what this turn has just learned. */
  id: string;
  item: string;
  statement: string;
  settled: boolean;
  quotes: { from: number; quote: string }[];
};

/** What the turn knows, in the short form that AI gets instead of the whole conversation. */
const gather = (...about: Parameters<typeof load>) =>
  step("CONTEXT_RETRIEVAL", async (note) => {
    const turn = await load(...about);
    note({
      findings: turn.known.map(({ id }) => id).slice(0, 60),
      unresolved: turn.known.filter(({ settled }) => !settled).length,
      answers: turn.said.size,
    });
    return turn;
  });

async function load(
  project: string,
  loaded: Pick<LoadedInterview, "questions">,
  response?: string,
) {
  const admin = createAdminClient();
  const [about, findings, skips, calls] = await Promise.all([
    admin
      .from("projects")
      .select("name, company, type, discovery_starts(idea)")
      .eq("id", project)
      .single(),
    admin
      .from("findings")
      .select("id, item, statement, classification, finding_evidence(response_id, quote)")
      .eq("project_id", project)
      .eq("outdated", false)
      .order("created_at"),
    admin
      .from("category_skips")
      .select("category")
      .eq("project_id", project)
      .eq("status", "reopened"),
    response
      ? admin
          .from("ai_calls")
          .select("id", { count: "exact", head: true })
          .eq("response_id", response)
      : null,
  ]);
  check("load the project", about);
  check("load the findings", findings);
  check("load the skipped topics", skips);
  if (calls) check("count the AI calls", calls);

  const numbers = new Map(
    loaded.questions.flatMap((q) => (q.response ? [[q.response.id, q.sequence] as const] : [])),
  );
  const start = about.data!.discovery_starts as { idea: string } | { idea: string }[] | null;
  return newTurn({
    project,
    response,
    questions: loaded.questions,
    building: about.data!.type,
    about: {
      name: about.data!.name ?? "",
      company: about.data!.company ?? "",
      idea: (Array.isArray(start) ? start[0] : start)?.idea ?? "",
    },
    known: findings.data!.map(
      ({ id, item, statement, classification, finding_evidence }): Known => ({
        id,
        item,
        statement,
        settled: classification !== "UNRESOLVED",
        quotes: finding_evidence.flatMap(({ response_id, quote }) => {
          const from = numbers.get(response_id);
          return from ? [{ from, quote }] : [];
        }),
      }),
    ),
    neverSkip: skips.data!.map(({ category }) => category),
    callsBefore: calls?.count ?? 0,
  });
}

/** One turn at work. The quality lab makes these too, for clients who do not exist. */
export const newTurn = (start: {
  project: string;
  response?: string;
  questions: InterviewQuestion[];
  building: string | null;
  about: About;
  known: Known[];
  neverSkip: string[];
  callsBefore: number;
}) => ({
  ...start,
  until: performance.now() + TURN_MS,
  said: new Map<number, Said>(
    start.questions.flatMap((q) => (q.response ? [[q.sequence, q.response]] : [])),
  ),
  /** The question the client did not understand, when it is being asked again. */
  notUnderstood: undefined as InterviewQuestion | undefined,
});
export type Turn = ReturnType<typeof newTurn>;

const ask = <T extends z.ZodType>(
  turn: Turn,
  request: Pick<AiRequest<T>, "purpose" | "instructions" | "schema" | "maxAttempts">,
  input: object,
): Promise<AiResult<z.infer<T>>> =>
  askAi({
    ...request,
    project: turn.project,
    response: turn.response,
    promptVersion: PROMPT_VERSION,
    deadlineMs: turn.until - performance.now(),
    input: JSON.stringify(input),
  });

/** Records why a draft was turned down. The interview goes on if that fails. */
async function refuse(call: string, reasons: string[]) {
  try {
    await ledger.refuse(call, reasons);
  } catch (error) {
    log.error("interview.refuse", { error });
  }
}

/** Failures that say something about one reply, not about the service. */
const wasReply = (result: { ok: false; reason: string }) =>
  ["invalid", "refused", "incomplete"].includes(result.reason);

/** Earlier questions that count as asked. One the client left open may be asked again. */
const askedBefore = (turn: Turn, interview: Interview) =>
  turn.questions.filter(
    ({ id, item, status, response }) =>
      // Asking for the same thing in simpler words is the point here.
      id !== turn.notUnderstood?.id &&
      (status === "open" ||
        (response && response.kind !== "skipped") ||
        (interview.items[item] ?? "open") !== "open"),
  );

const described = ({ about, building }: Turn) => ({
  name: about.name,
  ...(about.company && { company: about.company }),
  building,
  description: about.idea.slice(0, 2_000),
});

const context = (turn: Turn, interview: Interview) => ({
  client: described(turn),
  ...(turn.questions.length > 0 && { last_question: turn.questions.at(-1)!.text }),
  known: turn.known.map(({ settled, item, statement, quotes }) => ({
    item,
    statement,
    quotes,
    ...(!settled && { unresolved: true }),
  })),
  earlier_questions: askedBefore(turn, interview).map((question) => {
    const { sequence, item, text, response } = question;
    // Answers that were understood are in "known". Others are passed on as they were given.
    const unread = interview.items[item] === "answered";
    return {
      number: sequence,
      item,
      question: text,
      response: response?.kind ?? "none",
      ...(unread && response && { chosen: response.chosen, written: response.text.slice(0, 500) }),
    };
  }),
});

type Candidate = { item: string; text: string; suggestions: string[]; prepared: boolean };

/** Asks AI whether questions repeat, are answered already or miss their topic. Null when it cannot say. */
async function review(turn: Turn, interview: Interview, candidates: Candidate[]) {
  const earlier = askedBefore(turn, interview);
  const result = await ask(
    turn,
    {
      purpose: "check_question",
      instructions: checkInstructions,
      schema: checkSchema,
      maxAttempts: 1,
    },
    {
      earlier: earlier.map(({ sequence, text, response }) => ({
        number: sequence,
        question: text,
        ...(response && {
          answer: [...response.chosen, response.text].filter(Boolean).join("; ").slice(0, 300),
        }),
      })),
      client: described(turn),
      known: turn.known.filter(({ settled }) => settled).map(({ statement }) => statement),
      still_open: turn.known.filter(({ settled }) => !settled).map(({ statement }) => statement),
      new: candidates.map(({ item, text, suggestions }) => ({
        topic: [findCategory(item.split(".")[0]!)?.title, titleOf(item), findItem(item)?.find]
          .filter(Boolean)
          .join(": "),
        question: text,
        options: suggestions,
      })),
    },
  );
  if (!result.ok || result.data.questions.length !== candidates.length) return null;
  return result.data.questions.map(
    ({ same_as, already_answered, fits, assumes, useful }, index) => {
      const ours = candidates[index]!.prepared;
      const twin = earlier.find(({ sequence }) => sequence === same_as);
      const problems: string[] = [];
      // Prepared questions were written to differ from each other.
      if (twin && !(ours && twin.source === "prepared")) problems.push("repeated_meaning");
      if (already_answered) problems.push("already_answered");
      if (!fits && !ours) problems.push("off_topic");
      if (assumes && !ours) problems.push("assumes_too_much");
      // What we must know is asked in our own words when AI has nothing better.
      if (!useful && !(ours && findItem(candidates[index]!.item)?.must))
        problems.push("not_useful");
      return problems;
    },
  );
}

type FirstDraft = { draft: Draft; call: string };

/**
 * Chooses the next question. AI gets at most `drafts` tries, and everything it writes
 * is checked. After that comes a prepared question. Where neither works, the item is
 * recorded as unresolved, and we move on.
 */
export async function choose(
  turn: Turn,
  interview: Interview,
  { drafts, first, online = true }: { drafts: number; first?: FirstDraft; online?: boolean },
): Promise<{ next: Next | null; items: Record<string, ItemState> }> {
  const target = nextTarget(interview);
  if (!target) return { next: null, items: {} };

  const again = turn.notUnderstood;
  const earlier = askedBefore(turn, interview).map(({ text }) => text);
  // Simpler words, not the same ones.
  if (again) earlier.push(again.text);
  let current = first;
  let refused: { question: string; reasons: string[] } | undefined;
  while (online) {
    if (current) {
      const { draft, call } = current;
      const question = toQuestion(draft);
      const problems = await step("QUESTION_VALIDATION", async (note) => {
        let found = draftProblems(draft, target, earlier, {
          about: turn.about,
          said: turn.said,
          state: interview.items[target.item],
          last: turn.questions.at(-1)?.text,
        });
        if (found.length === 0) {
          const judged = await review(turn, interview, [{ ...question, prepared: false }]);
          found = judged ? judged[0]! : ["unchecked"];
          if (!judged) online = false;
        }
        note({ item: target.item, call, problems: found }, found.length > 0);
        return found;
      });
      if (problems.length === 0)
        return {
          next: {
            ...question,
            category: target.category,
            source: "ai",
            basis: basisIn(draft.based_on, turn.about, turn.said)!,
          },
          items: {},
        };
      await refuse(call, problems);
      refused = { question: question.text, reasons: problems };
    }
    if (drafts < 1 || !online) break;
    drafts--;
    const result = await ask(
      turn,
      {
        purpose: "draft_question",
        instructions: promptsFor(interview.version).nextInstructions,
        schema: promptsFor(interview.version).nextSchema,
        maxAttempts: 1,
      },
      {
        ...context(turn, interview),
        ask_about: target.item,
        ...(interview.asked.length === 0 && { opening: true }),
        follow_up: target.clarification && !mayUsePrepared(interview, target),
        ...(again && {
          not_understood: {
            question: again.text,
            options: again.suggestions,
            client_wrote: again.response?.text.slice(0, 500),
          },
        }),
        ...(refused && { refused }),
      },
    );
    current = result.ok ? { draft: result.data.next_question, call: result.call } : undefined;
    if (!result.ok && !wasReply(result)) online = false;
  }
  return fallBack(turn, interview, online);
}

async function fallBack(
  turn: Turn,
  interview: Interview,
  online: boolean,
): Promise<{ next: Next | null; items: Record<string, ItemState> }> {
  fellBack();
  const items: Record<string, ItemState> = {};
  const choices: { target: Target; passed: Record<string, ItemState> }[] = [];
  const now = () => ({ ...interview, items: { ...interview.items, ...items } });
  // Every round closes an item, so this ends.
  for (let target = nextTarget(now()); target; target = nextTarget(now())) {
    const said = turn.notUnderstood?.item === target.item && turn.notUnderstood.text;
    if (mayUsePrepared(now(), target) && preparedQuestion(target, turn.about.name).text !== said)
      choices.push({ target, passed: { ...items } });
    if (choices.length === (online ? 3 : 1)) break;
    items[target.item] = "unresolved";
  }
  if (choices.length === 0) return { next: null, items };

  const judged = online
    ? await review(
        turn,
        interview,
        choices.map(({ target }) => ({
          item: target.item,
          ...preparedQuestion(target, turn.about.name),
          prepared: true,
        })),
      )
    : null;
  const choice = judged ? choices.find((_, index) => judged[index]!.length === 0) : choices[0]!;
  if (choice) return { next: prepared(choice.target, turn.about), items: choice.passed };
  // None of them would add anything.
  for (const { target } of choices) items[target.item] = "unresolved";
  const later = await fallBack(turn, now(), false);
  return { next: later.next, items: { ...items, ...later.items } };
}

/**
 * Whether a question the client did not understand can be asked again. One that is still
 * open although it was asked before has had its second chance.
 */
function mayReword(interview: Interview, { item, response }: InterviewQuestion, before: ItemState) {
  const times = interview.asked.filter((question) => question.item === item).length;
  return (
    (response!.kind === "answered" || response!.kind === "unsure") &&
    (times === 1 || NEEDS_MORE.includes(before)) &&
    nextTarget({ ...interview, items: { ...interview.items, [item]: "open" } })?.item === item
  );
}

/** Reads one response. Returns what we may keep, and a draft of the next question if one was wanted. */
async function read(
  turn: Turn,
  interview: Interview,
  question: InterviewQuestion,
  wantsNext: boolean,
  /** What we knew about the item before this response. */
  before: ItemState = "open",
) {
  const { sequence, item, response } = question;
  // What could come next, depending on how AI judges this answer.
  const judged = (state: ItemState): Interview => ({
    ...interview,
    items: { ...interview.items, [item]: state },
  });
  const answered = response!.kind === "answered";
  const mayFollowUp = wantsNext && answered && nextTarget(judged("unclear"))?.item === item;
  const reword = wantsNext && mayReword(interview, question, before);
  const upcoming: string[] = [];
  const ahead = answered ? judged("covered") : interview;
  while (wantsNext && upcoming.length < 4) {
    const target = nextTarget({
      ...ahead,
      items: { ...ahead.items, ...Object.fromEntries(upcoming.map((key) => [key, "covered"])) },
    });
    if (!target) break;
    upcoming.push(target.item);
  }
  const result = await ask(
    turn,
    {
      purpose: "read_answer",
      instructions: promptsFor(interview.version).readingInstructions,
      schema: promptsFor(interview.version).readingSchema,
    },
    {
      ...context(turn, interview),
      may_skip: skippable(interview.version)
        .map(({ key }) => key)
        .filter(
          (key) =>
            !turn.neverSkip.includes(key) &&
            !interview.skippedCategories.includes(key) &&
            !interview.notApplicable.includes(key) &&
            !interview.asked.some(({ category, item }) => category === key || item === key),
        ),
      may_follow_up: mayFollowUp,
      may_reword: reword,
      next_items: upcoming,
      answer: {
        number: sequence,
        asked_about: item,
        question: question.text,
        response: response!.kind,
        chosen: response!.chosen.map((label) => ({
          label,
          meaning: question.details[question.suggestions.indexOf(label)] ?? "",
        })),
        written: response!.text,
      },
    },
  );
  if (!result.ok) return result;
  const drafted = result.data.next_question;
  const nextDraft = drafted ? { draft: drafted, call: result.call } : undefined;
  if (result.data.not_understood && response!.chosen.length === 0) {
    // Nothing was answered. Ask once more in simpler words, then leave it for the review.
    if (reword) turn.notUnderstood = question;
    return {
      ok: true as const,
      items: { [item]: reword ? "open" : "unresolved" } as Record<string, ItemState>,
      learned: NOTHING,
      attempts: result.attempts,
      first: nextDraft,
    };
  }

  const { items, learned } = await step("KNOWLEDGE_EXTRACTION", async (note) => {
    const kept = learn(result.data, {
      interview,
      said: turn.said,
      current: { sequence, item, kind: response!.kind },
      neverSkip: turn.neverSkip,
    });
    const { findings, skips } = kept.learned;
    if (skips.length > 0) kept.learned.skips = await supportedSkips(turn, interview, skips);
    note({
      item,
      state: kept.items[item],
      proposed: result.data.findings.length,
      kept: findings.length,
      unresolved: findings.filter(({ classification }) => classification === "UNRESOLVED").length,
      skips_proposed: result.data.skips.length,
      skips_kept: kept.learned.skips.length,
    });
    return kept;
  });
  return {
    ok: true as const,
    items,
    learned,
    attempts: result.attempts,
    first: nextDraft,
  };
}

/** A second look at whether the words really rule a topic out. Any doubt keeps the topic. */
async function supportedSkips(turn: Turn, interview: Interview, skips: Learned["skips"]) {
  const known = skippable(interview.version);
  const result = await ask(
    turn,
    {
      purpose: "check_skip",
      instructions: skipInstructions,
      schema: skipSchema,
      maxAttempts: 1,
    },
    {
      suggestions: skips.map(({ category, reason, quote }) => {
        const { title, covers } = known.find(({ key }) => key === category)!;
        return { topic: title, covers, reason, quote };
      }),
    },
  );
  if (!result.ok || result.data.supported.length !== skips.length) return [];
  return skips.filter((_, index) => result.data.supported[index]);
}

/** What AI may see of new findings when it drafts again within the same turn. */
function remember(turn: Turn, learned: Learned) {
  const numbers = new Map([...turn.said].map(([number, { id }]) => [id, number]));
  for (const { item, statement, classification, evidence } of learned.findings)
    turn.known.push({
      id: "",
      item,
      statement,
      settled: classification === "INFERRED",
      quotes: evidence.map(({ response, quote }) => ({ from: numbers.get(response)!, quote })),
    });
}

export const startInterview = (...about: Parameters<typeof start>) =>
  traced({ project: about[0], kind: "start_interview" }, () => start(...about));

async function start(project: string, user: string) {
  const rules: Interview = {
    version: INTERVIEW_VERSION,
    type: null,
    limits: LIMITS,
    asked: [],
    items: {},
    skippedCategories: [],
    notApplicable: [],
  };
  // The first question comes from the client's own idea. Without AI it is a prepared one.
  const turn = await gather(project, { questions: [] });
  rules.type = turn.building;
  let next = prepared(nextTarget(rules)!, turn.about);
  try {
    next = (await choose(turn, rules, { drafts: MAX_DRAFTS })).next ?? next;
  } catch (error) {
    log.error("interview.start", { error });
  }
  check(
    "start the interview",
    await createAdminClient().rpc("start_interview", {
      p_project: project,
      p_user: user,
      p_version: INTERVIEW_VERSION,
      p_limits: LIMITS,
      p_next: next,
    }),
  );
}

/** Carries on after a pause, or after finishing when there is more to ask. */
export const resumeInterview = (...about: Parameters<typeof resume>) =>
  traced({ project: about[0], kind: "resume_interview" }, () => resume(...about));

async function resume(project: string, user: string, interview: LoadedInterview) {
  if (interview.state !== "paused" && interview.state !== "review") return;
  const admin = createAdminClient();
  const steer = {
    p_project: project,
    p_user: user,
    p_version: interview.version,
    p_action: "resume",
  };
  if (interview.state === "paused") {
    check("resume the interview", await admin.rpc("steer_interview", steer));
    return;
  }
  const rules = reopened(interview.rules);
  const { next, items } = await choose(await gather(project, interview), rules, {
    drafts: MAX_DRAFTS,
  });
  if (next) {
    check(
      "resume the interview",
      await admin.rpc("steer_interview", {
        ...steer,
        p_items: { ...rules.items, ...items },
        p_next: next,
      }),
    );
  } else {
    // Nothing useful is left to ask, so the page stops offering it.
    check(
      "close the interview",
      await admin.rpc("save_interview_items", { p_project: project, p_items: items }),
    );
  }
}

function answeredLast(questions: InterviewQuestion[]) {
  const question = questions.findLast(({ response }) => response);
  if (!question) throw new Error("There is no response to finish");
  return question;
}
/** What an answer says about its item before anyone has read it. */
const stateOfAnswer = (rules: Interview, { item, response }: InterviewQuestion) => ({
  [item]: stateAfter(response!.kind, rules.items[item]),
});

/** What the newest answer taught us, and what to ask next. Saves nothing. */
export async function decide(turn: Turn, rules: Interview) {
  const question = answeredLast(turn.questions);
  const { response, item } = question;
  const withItems = (items: Record<string, ItemState>, notApplicable: string[] = []) => ({
    ...rules,
    items: { ...rules.items, ...items },
    notApplicable: [...rules.notApplicable, ...notApplicable],
  });
  let items: Record<string, ItemState> = stateOfAnswer(rules, question);
  let learned = NOTHING;
  let first: FirstDraft | undefined;
  // A turn that was cut off may have used its tries already.
  let drafts = Math.max(0, MAX_DRAFTS - turn.callsBefore);
  let online = drafts > 0;
  if (online && (response!.text || response!.chosen.length > 0)) {
    const result = await read(turn, withItems(items), question, true, rules.items[item]);
    drafts -= result.attempts;
    if (result.ok) {
      items = { ...items, ...result.items };
      ({ learned, first } = result);
      remember(turn, learned);
    } else {
      online = wasReply(result);
    }
  }
  const skipped = learned.skips.map(({ category }) => category);
  const chosen = await choose(turn, withItems(items, skipped), { drafts, first, online });
  return { items: { ...items, ...chosen.items }, learned, next: chosen.next };
}

/**
 * The second half of a turn. The response is already saved, so this can run again
 * whenever the first attempt did not finish, such as after a closed browser.
 */
export const completeTurn = (...about: Parameters<typeof complete>) =>
  traced(
    {
      project: about[0],
      kind: "turn",
      response: about[2].questions.findLast(({ response }) => response)?.response?.id,
    },
    () => complete(...about),
  );

async function complete(project: string, user: string, loaded: LoadedInterview) {
  const question = answeredLast(loaded.questions);
  const response = question.response!;
  const settle = async (
    items: Record<string, ItemState>,
    learned: Learned,
    next: Next | null,
  ): Promise<void> =>
    step("FINAL_OUTPUT", async (note) => {
      note({ item: next?.item, source: next?.source, basis: next?.basis.kind });
      check(
        "finish the turn",
        await createAdminClient().rpc("settle_turn", {
          p_project: project,
          p_user: user,
          p_version: loaded.version,
          p_response: response.id,
          p_items: items,
          p_learned: learned,
          p_next: next ?? undefined,
        }),
      );
    });

  const turn = await gather(project, loaded, response.id);
  try {
    const { items, learned, next } = await decide(turn, loaded.rules);
    await settle(items, learned, next);
  } catch (error) {
    // Whatever went wrong with AI, the client gets their next question.
    log.error("interview.turn", { error });
    const base = stateOfAnswer(loaded.rules, question);
    const rules = { ...loaded.rules, items: { ...loaded.rules.items, ...base } };
    const { next, items } = await fallBack(turn, rules, false);
    await settle({ ...base, ...items }, NOTHING, next);
  }
}

/** Reads one saved answer and keeps what it taught us. False when AI is not there to read it. */
async function readSaved(
  user: string,
  turn: Turn,
  { rules }: LoadedInterview,
  question: InterviewQuestion,
) {
  const result = await read(turn, rules, question, false);
  if (!result.ok) return wasReply(result);
  check(
    "save what an answer taught us",
    await createAdminClient().rpc("learn_from_edit", {
      p_project: turn.project,
      p_user: user,
      p_response: question.response!.id,
      p_items: result.items,
      p_learned: result.learned,
    }),
  );
  return true;
}

/** Reads a changed answer again. It does not use up a question. */
export const learnFromEdit = (...about: Parameters<typeof readEdit>) =>
  traced({ project: about[0], kind: "read_edit" }, () => readEdit(...about));

async function readEdit(
  project: string,
  user: string,
  loaded: LoadedInterview,
  questionId: string,
) {
  const question = loaded.questions.find(({ id }) => id === questionId);
  const response = question?.response;
  if (!question || !response || (!response.text && response.chosen.length === 0)) return;
  const turn = await gather(project, loaded, response.id);
  if (turn.callsBefore === 0) await readSaved(user, turn, loaded, question);
}

/** Reads the answers that were missed while AI was down. All of it ends within one turn's time. */
export async function readMissed(
  project: string,
  user: string,
  loaded: LoadedInterview,
  [first, ...rest]: InterviewQuestion[],
) {
  if (!first) return;
  const shared = await gather(project, loaded);
  const readOne = (question: InterviewQuestion) =>
    readSaved(user, { ...shared, response: question.response!.id }, loaded, question);
  // One at first: when AI is still down, there is no point in trying the others.
  if (!(await readOne(first))) return;
  for (let at = 0; at < rest.length && performance.now() < shared.until; at += 4)
    await Promise.all(rest.slice(at, at + 4).map(readOne));
}
