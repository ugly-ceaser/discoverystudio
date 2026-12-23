"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, requireUser } from "@/server/auth";
import { BANK_VERSION, type BankQuestion } from "./bank";
import { nextQuestion } from "./engine";
import { getDiscovery } from "./queries";
import { correctionSchema, moveSchema } from "./schema";
import { getInterview } from "./interview/queries";
import { resumeInterview, startInterview } from "./interview/turn";

export type MoveResult =
  | { status: "ok" | "stale" | "limited" | "signed_out" | "failed" }
  | { status: "invalid"; error: string };

type Advance = {
  project: string;
  user: string;
  version: number;
  action: string;
  question?: string;
  text?: string;
  key?: string;
  next: BankQuestion | null;
};

/** The database applies the move only if nothing changed since `version`. */
async function advance({ project, user, version, action, question, text, key, next }: Advance) {
  const { data, error } = await createAdminClient().rpc("advance_discovery", {
    p_project: project,
    p_user: user,
    p_version: version,
    p_action: action,
    p_question: question,
    p_text: text,
    p_key: key,
    p_next: next ?? undefined,
    p_bank_version: BANK_VERSION,
  });
  if (error) throw new Error(`Could not save the move: ${error.message}`);
  return data as "ok" | "stale";
}

/** Starts an interview, or carries on after a pause or an early finish. */
export async function beginDiscovery(form: FormData) {
  const user = await requireUser();
  const project = String(form.get("project"));
  const [interview, found] = await Promise.all([
    getInterview(user.supabase, project),
    getDiscovery(user.supabase, project),
  ]);
  if (!found) {
    await startInterview(project, user.id);
  } else if (interview) {
    await resumeInterview(project, user.id, interview);
  } else if (found.session.state !== "in_progress") {
    const { session, questions } = found;
    const open = questions.some((question) => question.status === "open");
    const next = open ? null : nextQuestion({ ...session, skipped_topics: [] }, questions);
    await advance({ project, user: user.id, version: session.version, action: "resume", next });
  }
  revalidatePath("/projects", "layout");
  redirect(`/projects/${project}/discovery`);
}

/** Saves what the client did and opens the next question. */
export async function moveOn(project: string, input: unknown): Promise<MoveResult> {
  const user = await currentUser();
  if (!user) return { status: "signed_out" };
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues.find(({ path }) => path[0] === "text");
    return issue ? { status: "invalid", error: issue.message } : { status: "failed" };
  }
  const move = parsed.data;

  try {
    const found = await getDiscovery(user.supabase, String(project));
    if (!found) return { status: "failed" };
    const { session, questions } = found;
    const current = questions.find((question) => question.status === "open");
    if (move.action === "answer" && current?.id === move.question && current.options) {
      if (!current.options.includes(move.text)) {
        return { status: "invalid", error: "Choose the closest answer, or skip this question." };
      }
    }
    const skipped =
      move.action === "skip_topic" && current
        ? [...session.skipped_topics, current.topic]
        : session.skipped_topics;
    const asksNext = move.action !== "pause" && move.action !== "finish";
    const status = await advance({
      ...move,
      project: String(project),
      user: user.id,
      next: asksNext ? nextQuestion({ ...session, skipped_topics: skipped }, questions) : null,
    });
    revalidatePath("/projects", "layout");
    return { status };
  } catch (error) {
    // Never log what the client wrote.
    log.error("discovery.move", { error, action: move.action });
    return { status: "failed" };
  }
}

/** Replaces an answer or fills in a skipped question. The earlier words are kept. */
export async function correctAnswer(project: string, input: unknown): Promise<MoveResult> {
  const user = await currentUser();
  if (!user) return { status: "signed_out" };
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues.find(({ path }) => path[0] === "text");
    return issue ? { status: "invalid", error: issue.message } : { status: "failed" };
  }
  const { question, replaces, text, key } = parsed.data;
  try {
    const { data, error } = await createAdminClient().rpc("correct_answer", {
      p_project: String(project),
      p_user: user.id,
      p_question: question,
      // The generated types do not know that null is allowed here.
      p_replaces: replaces as string,
      p_text: text,
      p_key: key,
    });
    if (error) throw new Error(`Could not save the correction: ${error.message}`);
    revalidatePath("/projects", "layout");
    return { status: data as "ok" | "stale" | "limited" };
  } catch (error) {
    log.error("discovery.correct", { error });
    return { status: "failed" };
  }
}
