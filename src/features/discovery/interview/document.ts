import { longDate } from "@/lib/date";
import { PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import { buildBlueprint, type Blueprint } from "./blueprint";
import { findCategory, findItem, leftOutTitle, titleOf } from "./categories";
import type { LoadedInterview } from "./queries";
import {
  label,
  sectionOf,
  sectionsFor,
  suggestionParts,
  type PartKey,
  type Section,
} from "./master";
import type { ReviewLine, ReviewTopic } from "./review";
import type { Suggestion } from "./suggestions";

/**
 * The product requirements document, assembled by code from what the client approved:
 * their requirements, and the suggestions they accepted. Every line is copied as it is.
 * It is saved whole, titles included, so later changes to the app never change an
 * approved document.
 */

type Quote = {
  written: boolean;
  quote: string;
  /** Number of the answer it is from. */ answer: number | null;
};
type Line = {
  id: string;
  /** Such as "4.2", to point at in a conversation. */
  ref: string;
  about: string;
  text: string;
  /** The question, when the line is an answer that is shown as it was given. */
  asked: string | null;
  /** Written by the client in the review, so it is its own evidence. */
  own: boolean;
  quotes: Quote[];
  /** Ours, and accepted by the client. "changed" when they reworded it. */
  suggested?: true;
  changed?: true;
  /** What it means in everyday words. */
  means?: string;
  /** The lines it follows from, such as "18.2". */
  from?: string[];
};
export type DocumentSection = {
  key: string;
  /** Such as "4", "31A" or "C". */
  number: number | string;
  title: string;
  lines: Line[];
  part?: string;
  block?: Section["block"];
  /** Nothing is decided here yet, although it matters. */
  undecided?: true;
};
export type DocumentContent = {
  /**
   * 1 had only the client's own topics. 2 follows the master structure. 3 is read as the
   * Product Blueprint, and keeps the master structure for the people who will build it.
   */
  format: 1 | 2 | 3;
  blueprint?: Blueprint;
  name: string;
  building: string;
  company: string | null;
  role: string | null;
  idea: string;
  understoodAt: string;
  topics: DocumentSection[];
  open: { topic: string; about: string; why: OpenReason; detail: string | null; quotes: Quote[] }[];
  leftOut: { title: string; reason: string | null; quotes: Quote[] }[];
  /** The answers that the lines rest on, in full. */
  answers: { number: number; question: string; chosen: string[]; text: string }[];
  /** Versions approved before this one. */
  history?: { version: number; approvedAt: string }[];
  /** Sections that have no place in this product. */
  omitted?: string[];
};
export type OpenReason = "unclear" | "unsure" | "not_discussed" | "waiting" | "not_prepared";

export type DocumentProject = {
  name: string | null;
  type: string | null;
  company: string | null;
  client_role: string | null;
  idea: string;
};

export function buildDocument(
  project: DocumentProject,
  interview: Pick<LoadedInterview, "questions" | "rules" | "skips">,
  topics: ReviewTopic[],
  understoodAt: string,
  {
    suggestions = [],
    missing = [],
    history = [],
  }: {
    suggestions?: Suggestion[];
    /** Groups of suggestions that were never written. */
    missing?: PartKey[];
    history?: { version: number; approvedAt: string }[];
  } = {},
): DocumentContent {
  const { type } = interview.rules;
  const answered = new Map(
    interview.questions.flatMap((question) =>
      question.response ? [[question.response.id, question] as const] : [],
    ),
  );
  const cited = new Set<number>();
  const quotes = (evidence: ReviewLine["evidence"]): Quote[] =>
    evidence.map(({ response, written, quote }) => {
      const answer = answered.get(response)?.sequence ?? null;
      if (answer) cited.add(answer);
      return { written, quote, answer };
    });

  const sections = sectionsFor(type);
  const place = (item: string) => sectionOf(item, type);
  // Every approved line stands in exactly one section, in the order that section lists.
  const approved = Map.groupBy(
    topics.flatMap(({ lines }) => lines),
    ({ item }) => place(item).key,
  );
  const refs = new Map<string, string>();
  const ownLines = new Map(
    sections.map(({ key, number, items }) => [
      key,
      (approved.get(key) ?? [])
        .toSorted((a, b) => items.indexOf(a.item) - items.indexOf(b.item))
        .map(({ id, item, source, statement, evidence }, at): Line => {
          const ref = `${number}.${at + 1}`;
          refs.set(id, ref);
          return {
            id,
            ref,
            about: titleOf(item),
            text: statement,
            asked:
              source === "answer"
                ? (answered.get(evidence[0]?.response ?? "")?.text ?? null)
                : null,
            own: source === "client",
            quotes: source === "client" ? [] : quotes(evidence),
          };
        }),
    ]),
  );
  const ourLines = ({ key, number }: Section): Line[] =>
    suggestions
      .filter(({ section, status }) => section === key && status === "accepted")
      .map(({ id, title, statement, means, own_words, based_on }, at) => ({
        id,
        ref: `${number}.${ownLines.get(key)!.length + at + 1}`,
        about: title,
        text: own_words ?? statement,
        asked: null,
        own: false,
        quotes: [],
        suggested: true,
        // What we wrote about our wording may not fit theirs.
        ...(own_words ? { changed: true as const } : { means }),
        from: based_on.flatMap((line) => refs.get(line) ?? []),
      }));

  const gap = (section: Section, about: string, why: OpenReason) => ({
    topic: label(section),
    about,
    why,
    detail: null,
    quotes: [],
  });
  const undecided = new Set<string>();
  const at = (item: string) => {
    undecided.add(place(item).key);
    return place(item);
  };
  const gaps = (items: { key: string; title: string }[], why: OpenReason) =>
    items.map((item) => gap(at(item.key), item.title, why));
  const open: DocumentContent["open"] = [
    ...topics.flatMap(({ points, unclear, unsure, notDiscussed }) => [
      ...points.map(({ item, statement, evidence }) => ({
        ...gap(at(item), titleOf(item), "unclear"),
        detail: statement,
        quotes: quotes(evidence),
      })),
      ...gaps(unclear, "unclear"),
      ...gaps(unsure, "unsure"),
      // A detail nobody raised is no gap where its section already says something.
      ...gaps(
        notDiscussed.filter(
          ({ key }) =>
            findItem(key)?.must !== false ||
            !(
              approved.has(place(key).key) ||
              suggestions.some(
                ({ section, status }) => section === place(key).key && status === "accepted",
              )
            ),
        ),
        "not_discussed",
      ),
    ]),
    ...sections.flatMap((section) => {
      const waiting = suggestions.filter(
        (one) => one.section === section.key && one.status === "waiting",
      );
      if (waiting.length > 0) undecided.add(section.key);
      return waiting.map(({ title }) => gap(section, title, "waiting"));
    }),
    // Said once for each group, because nobody can know yet which sections it would fill.
    ...suggestionParts
      .filter(({ key }) => missing.includes(key))
      .map(({ title }) => ({
        topic: "Our suggestions",
        about: title,
        why: "not_prepared" as const,
        detail: null,
        quotes: [],
      })),
  ];

  const leftOut = [
    ...interview.skips.map(({ category, reason, kind, quote }) => ({
      title: leftOutTitle(category),
      reason,
      quotes: [{ written: kind === "written", quote, answer: null }],
    })),
    // "Doesn't apply" is an answer, and builders need to know it.
    ...topics.flatMap(({ key, title, lines }) =>
      findCategory(key)!
        .items.filter(
          (item) =>
            interview.rules.items[item.key] === "not_applicable" &&
            !lines.some((line) => line.item === item.key),
        )
        .map((item) => ({ title: `${title}: ${item.title}`, reason: null, quotes: [] })),
    ),
  ];

  const answers = interview.questions
    .filter(({ sequence }) => cited.has(sequence))
    .map(({ sequence, text, response }) => ({
      number: sequence,
      question: text,
      chosen: response!.chosen,
      text: response!.text,
    }));
  const filled = {
    left_out: leftOut.length > 0,
    open: open.length > 0,
    answers: answers.length > 0,
  };
  const all = sections.map((section) => {
    const { key, number, title, part, block } = section;
    const lines = [...ownLines.get(key)!, ...ourLines(section)];
    return {
      include:
        lines.length > 0 ||
        undecided.has(key) ||
        (block !== undefined && (block in filled ? filled[block as keyof typeof filled] : true)),
      section: {
        key,
        number,
        title,
        part,
        lines,
        ...(block && { block }),
        ...(lines.length === 0 && undecided.has(key) && { undecided: true as const }),
      },
    };
  });
  const shown = all.filter(({ include }) => include).map(({ section }) => section);
  return {
    format: 3,
    blueprint: buildBlueprint({ topics: shown, leftOut, open }),
    name: project.name ?? "Your project",
    building: PROJECT_TYPES[project.type as ProjectType] ?? PROJECT_TYPES.not_sure,
    company: project.company || null,
    role: project.client_role || null,
    idea: project.idea,
    understoodAt,
    topics: shown,
    open,
    leftOut,
    answers,
    history,
    omitted: all
      .filter(({ include, section }) => !include && section.block === undefined)
      .map(({ section }) => label({ ...section, number: String(section.number) })),
  };
}

export const openReasons: Record<OpenReason, string> = {
  unclear: "Still unclear",
  unsure: "The client isn’t sure yet",
  not_discussed: "Not discussed",
  waiting: "We suggested something, and the client hasn’t decided yet",
  not_prepared: "Not worked out yet",
};

export const documentName = ({ blueprint }: DocumentContent) =>
  blueprint ? "Product Blueprint" : "Product requirements document";

/** What the front of the document says about the project. */
export const factsOf = (
  { building, company, role, understoodAt }: DocumentContent,
  version: number,
) => [
  { label: "Building", value: building },
  ...(company ? [{ label: "Company", value: company }] : []),
  ...(role ? [{ label: "Client’s role", value: role }] : []),
  { label: "Requirements confirmed", value: longDate(understoodAt) },
  { label: "Version", value: String(version) },
];

/** Every section in order, the same way for both formats. */
export function sectionsIn({ format, topics, open, leftOut, answers }: DocumentContent) {
  const extra = (key: string, title: string, block: Section["block"]): DocumentSection => ({
    key,
    number: "",
    title,
    lines: [],
    block,
  });
  const all =
    format !== 1
      ? topics
      : [
          extra("idea", "The idea", "idea"),
          ...topics,
          ...(open.length > 0 ? [extra("open", "Open questions", "open")] : []),
          ...(leftOut.length > 0
            ? [extra("left-out", "Not part of this product", "left_out")]
            : []),
          ...(answers.length > 0 ? [extra("answers", "The client’s answers", "answers")] : []),
        ];
  return all.map((section, index) => ({
    ...section,
    id: `doc-${section.key}`,
    heading: section.number === "" ? section.title : `${section.number}. ${section.title}`,
    /** Only where a new part begins. */
    opens: section.part && section.part !== all[index - 1]?.part ? section.part : null,
  }));
}
export type ShownSection = ReturnType<typeof sectionsIn>[number];

/** The parts of the document, in order. The page and the PDF link to them. */
export const contentsOf = (content: DocumentContent) =>
  content.blueprint
    ? content.blueprint.chapters.map(({ key, number, title }) => ({
        id: `doc-${key}`,
        title: `${number} ${title}`,
        opens: null,
      }))
    : sectionsIn(content).map(({ id, heading, opens }) => ({ id, title: heading, opens }));
