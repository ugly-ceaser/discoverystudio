import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { INTERVIEW_VERSION, LIMITS } from "./categories";
import {
  nextTarget,
  preparedQuestion,
  reopened,
  stateFromResponses,
  type Interview,
  type Target,
} from "./engine";
import type { InterviewQuestion, LoadedInterview } from "./queries";

/** The question to ask, in the shape the database expects. */
function draft(target: Target | null) {
  if (!target) return undefined;
  const { category, item } = target;
  return { category, item, ...preparedQuestion(target), source: "prepared" };
}

function check(what: string, { error }: { error: { message: string } | null }) {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
}

/** Every item the client has responded to, going by their newest words. */
export function itemStates(questions: InterviewQuestion[]) {
  const kinds = Map.groupBy(
    questions.filter(({ response }) => response),
    ({ item }) => item,
  );
  return Object.fromEntries(
    [...kinds].map(([item, mine]) => [
      item,
      stateFromResponses(mine.map(({ response }) => response!.kind)),
    ]),
  );
}

export async function startInterview(project: string, user: string) {
  const rules: Interview = {
    limits: LIMITS,
    asked: [],
    items: {},
    skippedCategories: [],
    notApplicable: [],
  };
  check(
    "start the interview",
    await createAdminClient().rpc("start_interview", {
      p_project: project,
      p_user: user,
      p_version: INTERVIEW_VERSION,
      p_limits: LIMITS,
      p_next: draft(nextTarget(rules))!,
    }),
  );
}

/** Carries on after a pause, or after finishing when there is more to ask. */
export async function resumeInterview(project: string, user: string, interview: LoadedInterview) {
  if (interview.state !== "paused" && interview.state !== "review") return;
  const rules = reopened(interview.rules);
  check(
    "resume the interview",
    await createAdminClient().rpc("steer_interview", {
      p_project: project,
      p_user: user,
      p_version: interview.version,
      p_action: "resume",
      ...(interview.state === "review" && {
        p_items: rules.items,
        p_next: draft(nextTarget(rules)),
      }),
    }),
  );
}

/**
 * The second half of a turn. The response is already saved, so this can run again
 * whenever the first attempt did not finish, such as after a closed browser.
 */
export async function completeTurn(project: string, user: string, interview: LoadedInterview) {
  const states = itemStates(interview.questions);
  const next = nextTarget({ ...interview.rules, items: { ...interview.rules.items, ...states } });
  check(
    "finish the turn",
    await createAdminClient().rpc("finish_turn", {
      p_project: project,
      p_user: user,
      p_version: interview.version,
      p_items: states,
      p_next: draft(next),
    }),
  );
}
