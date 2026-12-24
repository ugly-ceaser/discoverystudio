import { z } from "zod";
import { ANSWER_MAX } from "../schema";
import { categories } from "./categories";
import { ASK_MAX } from "./limits";

const text = z.string().trim().max(ANSWER_MAX, "Use 10,000 characters or fewer.").default("");

/** A client may choose suggestions, write, or both. Being unsure is an answer of its own. */
export const responseSchema = z
  .object({
    question: z.uuid(),
    key: z.uuid(),
    kind: z.enum(["answered", "unsure", "not_applicable", "skipped"]),
    text,
    chosen: z.array(z.string().max(200)).max(5).default([]),
  })
  .refine(({ kind, text, chosen }) => kind !== "answered" || text || chosen.length > 0, {
    path: ["text"],
    message: "Choose or write an answer, or use one of the other buttons.",
  })
  // Choices belong to answers only. Words are kept whatever the client chose.
  .transform((response) =>
    response.kind === "answered" ? response : { ...response, chosen: [] as string[] },
  );
export type ResponseInput = z.input<typeof responseSchema>;

export const respondSchema = z.object({
  version: z.int(),
  skipCategory: z.boolean().default(false),
  response: responseSchema,
});
export const reviseSchema = z.object({
  replaces: z.uuid().nullable(),
  response: responseSchema,
});
export const reopenSchema = z.object({ category: z.string().max(50) });
export const steerSchema = z.object({ version: z.int(), action: z.enum(["pause", "finish"]) });

const itemKeys = categories.flatMap(({ items }) => items.map(({ key }) => key));
export const writeSchema = z.object({
  key: z.uuid(),
  item: z.enum(itemKeys),
  /** The line or unclear point these words replace. */
  finding: z.uuid().optional(),
  text: z
    .string()
    .trim()
    .min(1, "Write what it should say.")
    .max(ANSWER_MAX, "Use 10,000 characters or fewer."),
});
export const retireSchema = z.object({ finding: z.uuid() });
export const approveTopicSchema = z.object({
  category: z.string().max(50),
  /** Every line the client saw in the topic. */
  findings: z.array(z.uuid()).min(1).max(1_000),
});
export const approveSchema = z.object({ version: z.int() });
export const prepareSchema = z.object({});
export const approveDocumentSchema = z.object({
  approval: z.uuid(),
  /** Of the content the client read. */
  fingerprint: z.string().length(64),
});

export const decideSchema = z
  .object({
    /** Exactly those the page showed. */
    suggestions: z.array(z.uuid()).min(1).max(100),
    decision: z.enum(["accepted", "refused"]),
    /** The client's own wording for one suggestion. */
    text: z
      .string()
      .trim()
      .min(1, "Write what it should say.")
      .max(1_000, "Use 1,000 characters or fewer.")
      .optional(),
  })
  .refine(({ text, suggestions, decision }) =>
    text === undefined ? true : suggestions.length === 1 && decision === "accepted",
  );

export const explainInputSchema = z.object({
  question: z.uuid(),
  ask: z.string().trim().min(1).max(ASK_MAX),
  /** What they asked just before, so "what do you mean?" makes sense. */
  earlier: z
    .array(z.object({ ask: z.string().max(ASK_MAX), answer: z.string().max(1_000) }))
    .max(3)
    .default([]),
});
export type ExplainInput = z.output<typeof explainInputSchema>;
