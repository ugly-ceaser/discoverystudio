import {
  categoriesFor,
  categoryLimit,
  findItem,
  FOUR_PARTS,
  type Category,
  type Item,
  type Limits,
} from "./categories";

/** The rules of the interview. AI may draft a question, but only this code decides what is asked and when it ends. */

/**
 * What we know about one checklist item.
 * "answered" means nobody has judged the answer yet. An answer alone is never enough.
 * "unsure" is not a "no", and "not_applicable" is not a gap.
 */
export const ITEM_STATES = [
  "open",
  "answered",
  "partly",
  "unclear",
  "conflict",
  "covered",
  "unsure",
  "not_applicable",
  "skipped",
  /** Still not clear, and we have stopped asking. */
  "unresolved",
] as const;
export type ItemState = (typeof ITEM_STATES)[number];

export type Interview = {
  /** The version of the questions this session started with. */
  version: number;
  /** What the client is building, such as "website". */
  type: string | null;
  limits: Limits;
  /** Every question so far, in order. */
  asked: { category: string; item: string }[];
  /** Items missing here are open. */
  items: Record<string, ItemState>;
  skippedCategories: string[];
  /** Categories, or since version 4 single items, that the client's words ruled out. */
  notApplicable: string[];
  /** Minutes spent answering so far. Without it, the interview is not paced. */
  minutes?: number;
};

/**
 * Discovery should take about 15 minutes, review included. After `brief`, only what we
 * must know is asked. After `last`, one question for each part that had none. Then it ends.
 */
export const PACE = { brief: 7, last: 10, end: 12 };
/** Follow-ups in a row on one item. */
const FOLLOW_UPS = 2;

export type Target = { category: string; item: string; clarification: boolean };

export const NEEDS_MORE: ItemState[] = ["partly", "unclear", "conflict"];
const stateOf = ({ items, notApplicable }: Interview, { key }: Item): ItemState =>
  notApplicable.includes(key) ? "not_applicable" : (items[key] ?? "open");
const isRelevant = ({ skippedCategories, notApplicable }: Interview, { key }: Category) =>
  !skippedCategories.includes(key) && !notApplicable.includes(key);

/** Whether this session asks about an item: it began with it, and it fits the product. */
const isAsked = ({ version, type }: Interview, { question, since = 0, types }: Item) =>
  question !== undefined &&
  version >= since &&
  (!types || types.some((one) => one === (type ?? "not_sure")));
const isRequired = (interview: Interview, item: Item) => item.must && isAsked(interview, item);

/** The best question to ask in one category, or null when it is done or out of questions. */
function targetIn(interview: Interview, category: Category): Target | null {
  const { limits, asked } = interview;
  if (!isRelevant(interview, category)) return null;
  const mine = asked.filter((question) => question.category === category.key);
  const items = new Set(mine.map((question) => question.item));
  if (mine.length >= categoryLimit(limits, category.key)) return null;

  const left = limits.total - asked.length;
  if (left < 1) return null;
  const minutes = interview.minutes ?? 0;
  if (minutes >= PACE.end || (minutes >= PACE.last && mine.length > 0)) return null;
  const categories = categoriesFor(interview.version);
  // Later categories must each still get a question.
  const waiting = categories.filter(
    (other) =>
      other !== category &&
      isRelevant(interview, other) &&
      !asked.some((question) => question.category === other.key) &&
      other.items.some(
        (item) => isRequired(interview, item) && stateOf(interview, item) === "open",
      ),
  ).length;
  if (mine.length > 0 && left - 1 < waiting) return null;

  const parts = interview.version >= FOUR_PARTS;
  // Enough is enough: something useful is asked only in the place of something we must
  // know that the client had already told us.
  const usual = category.items.filter(
    (item) => isRequired(interview, item) && stateOf(interview, item) !== "not_applicable",
  ).length;
  const extra = mine.length >= usual;
  const last = asked.at(-1)?.item;
  const run = asked.length - 1 - asked.findLastIndex(({ item }) => item !== last);
  const ready = category.items.filter((item) => {
    if (!isAsked(interview, item)) return false;
    if (parts && !item.must && !items.has(item.key) && extra) return false;
    const state = stateOf(interview, item);
    if (items.has(item.key))
      return (
        mine.length - items.size < limits.clarifications &&
        !(item.key === last && run > FOLLOW_UPS) &&
        (state === "open" || NEEDS_MORE.includes(state))
      );
    return state === "open" || NEEDS_MORE.includes(state);
  });
  // Finish what was started, then what we must learn, then what is useful. When few
  // questions are left, only what we must learn. Older sessions keep the order they had.
  const room = parts ? categoryLimit(limits, category.key) - mine.length : left;
  const essential = (parts ? [category] : categories)
    .filter((other) => isRelevant(interview, other))
    .flatMap((other) => other.items)
    .filter(
      // One that is asked again in simpler words keeps no place for itself.
      (item) =>
        isRequired(interview, item) && stateOf(interview, item) === "open" && !items.has(item.key),
    ).length;
  const crowded =
    (interview.version >= 3 && essential > 0 && room <= essential) || minutes >= PACE.brief;
  const required = ready.find((item) => item.must && !items.has(item.key));
  const next = crowded
    ? required
    : (ready.find((item) => items.has(item.key)) ?? required ?? ready[0]);
  return next
    ? { category: category.key, item: next.key, clarification: items.has(next.key) }
    : null;
}

/**
 * Both places the interview could go. AI drafts a question for each, and the
 * backend picks one after it has judged the answer.
 */
export function targets(interview: Interview): { stay: Target | null; move: Target | null } {
  const categories = categoriesFor(interview.version);
  const last = interview.asked.at(-1)?.category;
  const at = categories.findIndex((category) => category.key === last);
  const others = [...categories.slice(at + 1), ...categories.slice(0, Math.max(at, 0))];
  let move: Target | null = null;
  for (const category of others) if ((move = targetIn(interview, category))) break;
  return { stay: at < 0 ? null : targetIn(interview, categories[at]!), move };
}

/** What to ask next, or null when the interview is over. */
export function nextTarget(interview: Interview): Target | null {
  const { stay, move } = targets(interview);
  return stay ?? move;
}

/** The question we wrote ourselves, about the client's own project by name. */
export function preparedQuestion(target: Pick<Target, "item">, name?: string | null) {
  const question = findItem(target.item)?.question;
  if (!question) throw new Error(`No prepared question for ${target.item}`);
  const called = name?.trim();
  return {
    ...question,
    // A very long name would drown the question.
    text: question.text.replace("{name}", () =>
      called && called.length <= 60 ? called : "your project",
    ),
  };
}

export type CategoryState =
  | "NOT_EXPLORED"
  | "IN_PROGRESS"
  | "NEEDS_CLARIFICATION"
  | "SUFFICIENT"
  | "CONFIRMED"
  | "NOT_APPLICABLE";

/** `confirmed` lists categories the client approved in the review. Nothing else may confirm one. */
export function categoryState(
  interview: Interview,
  category: Category,
  confirmed: string[] = [],
): CategoryState {
  if (confirmed.includes(category.key)) return "CONFIRMED";
  if (interview.notApplicable.includes(category.key)) return "NOT_APPLICABLE";
  const required = category.items
    .filter((item) => isRequired(interview, item))
    .map((i) => stateOf(interview, i));
  if (required.every((state) => state === "not_applicable")) return "NOT_APPLICABLE";
  const all = category.items.map((item) => stateOf(interview, item));
  if (
    all.some((state) => state === "unsure" || state === "unresolved" || NEEDS_MORE.includes(state))
  )
    return "NEEDS_CLARIFICATION";
  if (required.every((state) => state === "covered" || state === "not_applicable"))
    return "SUFFICIENT";
  const started = interview.asked.some((question) => question.category === category.key);
  return started || all.some((state) => state !== "open") ? "IN_PROGRESS" : "NOT_EXPLORED";
}

/** What the review must list as unresolved. "Doesn't apply" is an answer, so it is not here. */
export function openPoints(interview: Interview) {
  const points = { unsure: [] as string[], unclear: [] as string[], notDiscussed: [] as string[] };
  for (const category of categoriesFor(interview.version)) {
    if (interview.notApplicable.includes(category.key)) continue;
    for (const item of category.items) {
      const state = stateOf(interview, item);
      if (state === "unsure") points.unsure.push(item.key);
      else if (state === "unresolved" || NEEDS_MORE.includes(state)) points.unclear.push(item.key);
      else if (
        // Of the four parts, everything we never came to is named. Nothing is hidden.
        (interview.version >= FOUR_PARTS
          ? isAsked(interview, item)
          : isRequired(interview, item)) &&
        (state === "open" || state === "skipped")
      )
        points.notDiscussed.push(item.key);
    }
  }
  return points;
}

export type ResponseKind = "answered" | "unsure" | "not_applicable" | "skipped";

/**
 * What the responses about one item say, oldest question first, before AI has judged them.
 * The newest one counts, but skipping a later question does not undo an earlier answer.
 */
export const stateFromResponses = (kinds: ResponseKind[]): ItemState =>
  kinds.findLast((kind) => kind !== "skipped") ?? (kinds.length > 0 ? "skipped" : "open");

/**
 * An item right after a response, before AI has judged it. Skipping a follow-up keeps
 * what was said earlier, but we do not ask a third time.
 */
export function stateAfter(kind: ResponseKind, before: ItemState = "open"): ItemState {
  if (kind !== "skipped") return kind;
  if (before === "open") return "skipped";
  return NEEDS_MORE.includes(before) ? "unresolved" : before;
}

/** Repeating a prepared question is only fair when the client never answered it. */
export const mayUsePrepared = (interview: Interview, target: Target) =>
  !target.clarification || (interview.items[target.item] ?? "open") === "open";

/** The interview as it would be if the client came back for more: skipped things are open again. */
export const reopened = (interview: Interview): Interview => ({
  ...interview,
  skippedCategories: [],
  // They chose to go on, so the clock no longer decides.
  minutes: undefined,
  items: Object.fromEntries(
    Object.entries(interview.items).map(([key, state]) => [
      key,
      state === "skipped" ? "open" : state,
    ]),
  ),
});

/** What an admin adds when they reopen an interview. The database allows no other total. */
export const extraLimits = (limits: Limits): Limits => ({
  total: limits.total + 5,
  // Without room in the categories, the extra questions could not be asked.
  category: limits.category && limits.category + 2,
  categories: Object.fromEntries(
    Object.entries(limits.categories ?? {}).map(([key, limit]) => [key, limit + 2]),
  ),
  clarifications: limits.clarifications + 1,
});

/** Progress for the client: where they are, not how well they answered. */
export function progress(interview: Interview, current: string | null) {
  return categoriesFor(interview.version).map(({ key, title }) => {
    const left = interview.skippedCategories.includes(key) || interview.notApplicable.includes(key);
    const asked = interview.asked.some((question) => question.category === key);
    const state =
      key === current ? "current" : left ? "skipped" : asked ? "done" : ("waiting" as const);
    return { key, title, state } as const;
  });
}
