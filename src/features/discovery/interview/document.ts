import { longDate } from "@/lib/date";
import { PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import { categories, findCategory } from "./categories";
import type { LoadedInterview } from "./queries";
import type { ReviewLine, ReviewTopic } from "./review";

/**
 * The product requirements document, assembled by code from what the client approved.
 * No AI is involved: every line is copied as it is. It is saved whole, titles included,
 * so later changes to the app never change an approved document.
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
};
export type DocumentContent = {
  /** Raise it when the shape changes. */
  format: 1;
  name: string;
  building: string;
  company: string | null;
  role: string | null;
  idea: string;
  understoodAt: string;
  topics: { key: string; number: number; title: string; lines: Line[] }[];
  open: { topic: string; about: string; why: OpenReason; detail: string | null; quotes: Quote[] }[];
  leftOut: { title: string; reason: string | null; quotes: Quote[] }[];
  /** The answers that the lines rest on, in full. */
  answers: { number: number; question: string; chosen: string[]; text: string }[];
};
export type OpenReason = "unclear" | "unsure" | "not_discussed";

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
): DocumentContent {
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

  const sections = topics
    .filter(({ lines }) => lines.length > 0)
    .map(({ key, title, lines }, index) => {
      const order = findCategory(key)!.items.map((item) => item.key);
      const sorted = lines.toSorted((a, b) => order.indexOf(a.item) - order.indexOf(b.item));
      return {
        key,
        number: index + 1,
        title,
        lines: sorted.map(({ id, item, source, statement, evidence }, at) => ({
          id,
          ref: `${index + 1}.${at + 1}`,
          about: itemTitle(item),
          text: statement,
          asked:
            source === "answer" ? (answered.get(evidence[0]?.response ?? "")?.text ?? null) : null,
          own: source === "client",
          quotes: source === "client" ? [] : quotes(evidence),
        })),
      };
    });

  const open = topics.flatMap(({ title, points, unclear, unsure, notDiscussed }) => {
    const gaps = (items: { title: string }[], why: OpenReason) =>
      items.map((item) => ({ topic: title, about: item.title, why, detail: null, quotes: [] }));
    return [
      ...points.map(({ item, statement, evidence }) => ({
        topic: title,
        about: itemTitle(item),
        why: "unclear" as const,
        detail: statement,
        quotes: quotes(evidence),
      })),
      ...gaps(unclear, "unclear"),
      ...gaps(unsure, "unsure"),
      ...gaps(notDiscussed, "not_discussed"),
    ];
  });

  const leftOut = [
    ...interview.skips.map(({ category, reason, kind, quote }) => ({
      title: findCategory(category)?.title ?? category,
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

  return {
    format: 1,
    name: project.name ?? "Your project",
    building: PROJECT_TYPES[project.type as ProjectType] ?? PROJECT_TYPES.not_sure,
    company: project.company || null,
    role: project.client_role || null,
    idea: project.idea,
    understoodAt,
    topics: sections,
    open,
    leftOut,
    answers: interview.questions
      .filter(({ sequence }) => cited.has(sequence))
      .map(({ sequence, text, response }) => ({
        number: sequence,
        question: text,
        chosen: response!.chosen,
        text: response!.text,
      })),
  };
}

const itemTitle = (key: string) =>
  categories.flatMap(({ items }) => items).find((item) => item.key === key)?.title ?? key;

export const openReasons: Record<OpenReason, string> = {
  unclear: "Still unclear",
  unsure: "The client isn’t sure yet",
  not_discussed: "Not discussed",
};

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

/** The parts of the document, in order. The page and the PDF link to them. */
export function contentsOf({ topics, open, leftOut, answers }: DocumentContent) {
  return [
    { id: "doc-idea", title: "The idea" },
    ...topics.map(({ key, number, title }) => ({ id: `doc-${key}`, title: `${number}. ${title}` })),
    ...(open.length > 0 ? [{ id: "doc-open", title: "Open questions" }] : []),
    ...(leftOut.length > 0 ? [{ id: "doc-left-out", title: "Not part of this product" }] : []),
    ...(answers.length > 0 ? [{ id: "doc-answers", title: "The client’s answers" }] : []),
  ];
}
