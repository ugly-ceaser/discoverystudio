import { z } from "zod";

export const ANSWER_MAX = 10_000;

export const answerField = z
  .string()
  .trim()
  .min(1, "Write an answer, or skip this question.")
  .max(ANSWER_MAX, "Use 10,000 characters or fewer.");

/** What the browser may ask for. The server works out the rest. */
export const moveSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("answer"),
    version: z.int(),
    question: z.uuid(),
    text: answerField,
    key: z.uuid(),
  }),
  z.object({ action: z.enum(["skip", "skip_topic"]), version: z.int(), question: z.uuid() }),
  z.object({ action: z.enum(["pause", "finish"]), version: z.int() }),
]);
export type Move = z.infer<typeof moveSchema>;

export const correctionSchema = z.object({
  question: z.uuid(),
  replaces: z.uuid().nullable(),
  text: answerField,
  key: z.uuid(),
});
export type Correction = z.infer<typeof correctionSchema>;
