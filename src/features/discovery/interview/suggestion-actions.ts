"use server";

import { getProject } from "@/features/projects/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MoveResult } from "../actions";
import { getInterview } from "./queries";
import { run, status } from "./run";
import { decideSchema, prepareSchema } from "./schema";
import { prepareSuggestions } from "./suggestions";

/** Writes what is still missing. Safe to ask for twice. */
export async function suggest(id: string): Promise<MoveResult> {
  return run("suggest", prepareSchema, {}, async (user) => {
    const project = await getProject(user.supabase, String(id));
    const interview = project && (await getInterview(user.supabase, project.id));
    if (interview?.state !== "approved") return { status: "stale" };
    return { status: await prepareSuggestions(project!, user.id, interview) };
  });
}

/** The client's decision about one suggestion or a whole group. */
export async function decide(id: string, input: unknown): Promise<MoveResult> {
  return run("decide", decideSchema, input, async (user, { suggestions, decision, text }) => ({
    status: status(
      await createAdminClient().rpc("decide_suggestions", {
        p_project: String(id),
        p_user: user.id,
        p_suggestions: suggestions,
        p_decision: decision,
        p_words: text,
      }),
    ),
  }));
}
