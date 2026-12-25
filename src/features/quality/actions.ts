"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/server/auth";
import { SEVERITIES, VERDICTS } from "./labels";
import { report } from "./queries";

export type ReviewResult = { ok: boolean; message: string } | null;

const text = z
  .string()
  .trim()
  .max(1000, "Use 1,000 characters or fewer.")
  .transform((value) => value || null);
const schema = z
  .object({
    run: z.string(),
    case: z.string(),
    verdict: z.enum(Object.keys(VERDICTS), "Choose what you think of it."),
    severity: z.enum(["", ...Object.keys(SEVERITIES)]).transform((value) => value || null),
    explanation: text,
    correction: text,
  })
  .refine(
    ({ verdict, severity, explanation }) => verdict === "CORRECT" || (severity && explanation),
    {
      message: "Say how bad it is, and what is wrong.",
    },
  );

/** Keeps what an admin thinks of one result of the lab. It changes no project and no result. */
export async function saveReview(_: ReviewResult, form: FormData): Promise<ReviewResult> {
  try {
    const user = await currentUser();
    if (!user?.admin) return { ok: false, message: "Sign in again to do this." };
    const input = schema.safeParse(Object.fromEntries(form));
    if (!input.success) return { ok: false, message: input.error.issues[0]!.message };
    const { run, case: id, ...opinion } = input.data;
    const result = report.results.find((one) => one.id === id);
    if (run !== report.at || !result)
      return { ok: false, message: "There is a newer test. Reload the page first." };
    const { error } = await createAdminClient()
      .from("ai_reviews")
      .insert({
        ...opinion,
        run_at: report.at,
        case_id: id,
        status: result.status,
        admin_id: user.id,
        admin_email: user.email,
      });
    if (error) throw new Error(error.message);
    revalidatePath("/admin/quality/lab");
    return { ok: true, message: "Saved." };
  } catch (error) {
    log.error("quality.review", { error });
    return { ok: false, message: "That didn’t work. Try again in a moment." };
  }
}
