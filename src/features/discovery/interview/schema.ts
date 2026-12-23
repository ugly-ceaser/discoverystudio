import { z } from "zod";
import { ANSWER_MAX } from "../schema";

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
