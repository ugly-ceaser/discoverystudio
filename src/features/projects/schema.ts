import { z } from "zod";

export const PROJECT_TYPES = {
  website: "A website",
  mobile_app: "A mobile app",
  web_app: "A web app people sign in to",
  not_sure: "I’m not sure yet",
} as const;

export type ProjectType = keyof typeof PROJECT_TYPES;

const optionalText = z.string().trim().max(100, "Use 100 characters or fewer.").default("");

/** One schema for each setup step, in order. */
export const stepSchemas = [
  z.object({
    name: z
      .string()
      .trim()
      .min(1, "Give your project a name. You can change it later.")
      .max(100, "Use 100 characters or fewer."),
  }),
  z.object({
    type: z.enum(Object.keys(PROJECT_TYPES) as [ProjectType, ...ProjectType[]], {
      error: "Choose the closest match.",
    }),
  }),
  z.object({ company: optionalText, client_role: optionalText }),
] as const;

export const STEP_COUNT = stepSchemas.length;

export type SetupValues = {
  name: string | null;
  type: string | null;
  company: string | null;
  client_role: string | null;
};

/** The step to show: the one asked for if it is already reachable, else the next unfinished one. */
export function chooseStep(stepsDone: number, asked: unknown): number | null {
  const step = typeof asked === "string" ? Number(asked) : NaN;
  if (Number.isInteger(step) && step >= 1 && step <= Math.min(stepsDone + 1, STEP_COUNT)) {
    return step;
  }
  return stepsDone < STEP_COUNT ? stepsDone + 1 : null;
}
