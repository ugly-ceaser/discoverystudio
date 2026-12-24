"use server";

import { after } from "next/server";
import { getProject } from "@/features/projects/queries";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/server/auth";
import type { MoveResult } from "../actions";
import { explainQuestion } from "./explain";
import { getInterview } from "./queries";
import { run, status } from "./run";
import {
  explainInputSchema,
  reopenSchema,
  respondSchema,
  reviseSchema,
  steerSchema,
} from "./schema";
import { completeTurn, itemStates, learnFromEdit } from "./turn";

/** Saves the response first, then chooses the next question. */
export async function respond(project: string, input: unknown): Promise<MoveResult> {
  return run("respond", respondSchema, input, async (user, { version, skipCategory, response }) => {
    const saved = status(
      await createAdminClient().rpc("record_response", {
        p_project: String(project),
        p_user: user.id,
        p_version: version,
        p_question: response.question,
        p_kind: response.kind,
        p_key: response.key,
        p_text: response.text || undefined,
        p_chosen: response.chosen,
        p_skip_category: skipCategory,
      }),
    );
    if (saved !== "ok") return { status: saved };
    try {
      const interview = await getInterview(user.supabase, String(project));
      if (interview?.state === "thinking") await completeTurn(String(project), user.id, interview);
    } catch (error) {
      // The response is safe, and opening the page tries again.
      log.error("interview.turn", { error });
    }
    return { status: "ok" };
  });
}

/** Changes an earlier response. The old one is kept. */
export async function revise(project: string, input: unknown): Promise<MoveResult> {
  return run("revise", reviseSchema, input, async (user, { replaces, response }) => {
    const interview = await getInterview(user.supabase, String(project));
    const question = interview?.questions.find(({ id }) => id === response.question);
    if (!interview || !question) return { status: "failed" };
    const changed = interview.questions.map((other) =>
      other === question
        ? { ...question, response: { id: "", kind: response.kind, text: "", chosen: [] } }
        : other,
    );
    const saved = status(
      await createAdminClient().rpc("revise_response", {
        p_project: String(project),
        p_user: user.id,
        p_question: question.id,
        p_kind: response.kind,
        p_key: response.key,
        p_items: { [question.item]: itemStates(changed)[question.item] },
        p_replaces: replaces ?? undefined,
        p_text: response.text || undefined,
        p_chosen: response.chosen,
      }),
    );
    // The client does not have to wait while the new answer is read.
    // After the interview, the review reads whatever is new.
    const during = !["review", "approved"].includes(interview.state);
    if (saved === "ok" && during)
      after(async () => {
        try {
          const fresh = await getInterview(createAdminClient(), String(project));
          if (fresh) await learnFromEdit(String(project), user.id, fresh, question.id);
        } catch (error) {
          log.error("interview.learn", { error });
        }
      });
    return { status: saved };
  });
}

/** Brings back a topic that was left out. It is asked about in its turn. */
export async function reopenTopic(project: string, input: unknown): Promise<MoveResult> {
  return run("reopen", reopenSchema, input, async (user, { category }) => ({
    status: status(
      await createAdminClient().rpc("reopen_category", {
        p_project: String(project),
        p_user: user.id,
        p_category: category,
      }),
    ),
  }));
}

export async function steer(project: string, input: unknown): Promise<MoveResult> {
  return run("steer", steerSchema, input, async (user, { version, action }) => ({
    status: status(
      await createAdminClient().rpc("steer_interview", {
        p_project: String(project),
        p_user: user.id,
        p_version: version,
        p_action: action,
      }),
    ),
  }));
}

/** Explains a question before the client answers it. Nothing about the interview changes. */
export async function explain(
  project: string,
  input: unknown,
): Promise<{ status: "ok"; answer: string } | { status: "limited" | "signed_out" | "failed" }> {
  try {
    const user = await currentUser();
    if (!user) return { status: "signed_out" };
    const parsed = explainInputSchema.safeParse(input);
    if (!parsed.success) return { status: "failed" };
    const [found, interview] = await Promise.all([
      getProject(user.supabase, String(project)),
      getInterview(user.supabase, String(project)),
    ]);
    const question = interview?.questions.find(({ id }) => id === parsed.data.question);
    if (!found || !question) return { status: "failed" };
    return await explainQuestion(found, question, parsed.data);
  } catch (error) {
    log.error("interview.explain", { error });
    return { status: "failed" };
  }
}
