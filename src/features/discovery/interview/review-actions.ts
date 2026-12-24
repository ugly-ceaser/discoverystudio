"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import type { MoveResult } from "../actions";
import { openPoints } from "./engine";
import { getInterview } from "./queries";
import { getReview, prepareReview } from "./review";
import { run, status } from "./run";
import {
  approveSchema,
  approveTopicSchema,
  prepareSchema,
  retireSchema,
  writeSchema,
} from "./schema";

/** Reads and compares whatever the review still needs. */
export async function prepare(project: string): Promise<MoveResult> {
  return run("prepare", prepareSchema, {}, async (user) => {
    const interview = await getInterview(user.supabase, String(project));
    if (interview?.state !== "review") return { status: "stale" };
    return { status: await prepareReview(String(project), user.id, interview) };
  });
}

/** Saves the client's own words: a correction, an answer to an unclear point, or something new. */
export async function writeLine(project: string, input: unknown): Promise<MoveResult> {
  return run("write", writeSchema, input, async (user, { key, item, text, finding }) => ({
    status: status(
      await createAdminClient().rpc("write_line", {
        p_project: String(project),
        p_user: user.id,
        p_key: key,
        p_item: item,
        p_text: text,
        p_finding: finding,
      }),
    ),
  }));
}

/** Takes out a line that is wrong, or an unclear point that is none. */
export async function retireLine(project: string, input: unknown): Promise<MoveResult> {
  return run("retire", retireSchema, input, async (user, { finding }) => ({
    status: status(
      await createAdminClient().rpc("retire_line", {
        p_project: String(project),
        p_user: user.id,
        p_finding: finding,
      }),
    ),
  }));
}

/** Confirms exactly the lines the client saw. */
export async function approveTopic(project: string, input: unknown): Promise<MoveResult> {
  return run("approve_topic", approveTopicSchema, input, async (user, { category, findings }) => ({
    status: status(
      await createAdminClient().rpc("approve_topic", {
        p_project: String(project),
        p_user: user.id,
        p_category: category,
        p_findings: findings,
      }),
    ),
  }));
}

/** The first of the client's two approvals: we understood correctly. */
export async function approveDiscovery(project: string, input: unknown): Promise<MoveResult> {
  return run("approve", approveSchema, input, async (user, { version }) => {
    const interview = await getInterview(user.supabase, String(project));
    if (!interview || !(await getReview(String(project), interview)).ready)
      return { status: "stale" };
    return {
      status: status(
        await createAdminClient().rpc("approve_discovery", {
          p_project: String(project),
          p_user: user.id,
          p_version: version,
          p_open_points: openPoints(interview.rules),
        }),
      ),
    };
  });
}
