import type { ProjectType } from "@/features/projects/schema";

/** What a list of things to learn is made of. Both generations of the interview use it. */

export type Limits = {
  total: number;
  /** For a category without a limit of its own, including clarifications. */
  category: number;
  categories: Record<string, number>;
  /** Questions about an item that was already asked about, for each category. */
  clarifications: number;
};

export type PreparedQuestion = {
  /** "{name}" stands for the client's own name for the project. */
  text: string;
  /** What the question means, and why we ask, for someone who has never built software. */
  why: string;
  suggestions: string[];
  /** What choosing each suggestion means, in the same order. */
  details: string[];
  /** Whether more than one suggestion can be true. */
  multiple: boolean;
};
export type Item = {
  key: string;
  title: string;
  /** Without it, the category is not sufficient. */
  must: boolean;
  /** Used when AI is off or its question is refused. Items without one are never asked, only listened for. */
  question?: PreparedQuestion;
  /** What belongs here, for the client and for AI. */
  find?: string;
  /** Whether AI may suggest leaving it out, with evidence. */
  canSkip?: boolean;
  /** The first version of the interview that asks about it. Earlier ones only listen for it. */
  since?: number;
  /** Asked only for these kinds of product. Without it, for all of them. */
  types?: ProjectType[];
};
export type Category = {
  key: string;
  title: string;
  stage: string;
  /** Shown before discovery starts, and beside each question. */
  asks: string;
  find: string;
  /** Whether AI may suggest skipping all of it, with evidence. */
  canSkip: boolean;
  items: Item[];
};

type Suggestion = [label: string, detail: string];
export const ask = (text: string, why: string, options: Suggestion[], multiple = true) => ({
  text,
  why,
  suggestions: options.map(([label]) => label),
  details: options.map(([, detail]) => detail),
  multiple,
});
