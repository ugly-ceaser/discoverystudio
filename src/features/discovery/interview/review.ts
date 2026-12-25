import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { askAi } from "@/server/ai/ask";
import { step, traced } from "@/server/ai/trace";
import { categoriesFor } from "./categories";
import type { Finding } from "./checks";
import { NEEDS_MORE, openPoints, type Interview } from "./engine";
import { conflictInstructions, conflictSchema, PROMPT_VERSION } from "./prompts";
import { getInterview, type LoadedInterview } from "./queries";
import { readMissed } from "./turn";

/** The most contradictions to show. More would mean that the comparison went wrong. */
const MAX_CONFLICTS = 5;

/**
 * Everything that counts now, oldest first. It reads past row level security, so call
 * it only for a project the person may open.
 */
async function getLines(project: string) {
  const { data, error } = await createAdminClient()
    .from("findings")
    .select(
      "id, item, classification, source, statement, finding_evidence(response_id, kind, quote, starts_at)",
    )
    .eq("project_id", project)
    .eq("outdated", false)
    .order("created_at")
    .order("id");
  if (error) throw new Error(`Could not load the review: ${error.message}`);
  return data.map(({ finding_evidence, ...line }) => ({
    ...line,
    evidence: finding_evidence
      // Always the same order, so that the same content makes the same document.
      .sort(
        (a, b) =>
          (a.starts_at ?? 0) - (b.starts_at ?? 0) ||
          (a.quote < b.quote ? -1 : +(a.quote > b.quote)),
      )
      .map(({ response_id, kind, quote }) => ({
        response: response_id,
        written: kind === "written",
        quote,
      })),
  }));
}
export type ReviewLine = Awaited<ReturnType<typeof getLines>>[number];

const isLine = ({ classification }: ReviewLine) => classification !== "UNRESOLVED";

/** Answers that no line rests on, because AI was down or made nothing of them. */
export function missedAnswers({ questions, rules }: LoadedInterview, lines: ReviewLine[]) {
  const used = new Set(lines.flatMap(({ evidence }) => evidence.map(({ response }) => response)));
  return questions.filter(
    ({ item, response }) =>
      response?.kind === "answered" && rules.items[item] === "answered" && !used.has(response.id),
  );
}

/** The review, topic by topic. Built by code from what is saved, without any new AI text. */
export function reviewTopics(rules: Interview, lines: ReviewLine[]) {
  const open = openPoints(rules);
  return categoriesFor(rules.version)
    .filter(({ key }) => !rules.notApplicable.includes(key))
    .map(({ key, title, items }) => {
      const mine = lines.filter(({ item }) => items.some((one) => one.key === item));
      const topicLines = mine.filter(isLine);
      const points = mine.filter((line) => {
        const state = rules.items[line.item];
        // A later answer may have cleared it up.
        return !isLine(line) && state && [...NEEDS_MORE, "unresolved"].includes(state);
      });
      const gaps = (from: string[]) => items.filter(({ key }) => from.includes(key));
      return {
        key,
        title,
        lines: topicLines,
        points,
        unsure: gaps(open.unsure),
        // Points that say what is unclear are more useful than the name of the item.
        unclear: gaps(open.unclear).filter((item) => !points.some((p) => p.item === item.key)),
        notDiscussed: gaps(open.notDiscussed),
        approved:
          topicLines.length > 0 &&
          topicLines.every(({ classification }) => classification === "CLIENT_CONFIRMED"),
      };
    });
}
export type ReviewTopic = ReturnType<typeof reviewTopics>[number];

export async function getReview(project: string, interview: LoadedInterview) {
  const [lines, approval] = await Promise.all([
    getLines(project),
    createAdminClient()
      .from("discovery_approvals")
      .select("id, approved_at")
      .eq("project_id", project)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (approval.error) throw new Error(`Could not load the approval: ${approval.error.message}`);
  // Quotes in the order the client said them.
  const said = new Map(interview.questions.map((q) => [q.response?.id, q.sequence]));
  for (const { evidence } of lines)
    evidence.sort((a, b) => (said.get(a.response) ?? 0) - (said.get(b.response) ?? 0));
  return {
    /** False while answers still have to be read or compared. */
    ready: interview.checked && missedAnswers(interview, lines).length === 0,
    topics: reviewTopics(interview.rules, lines),
    /** Null when something changed since, or nothing was approved yet. */
    approval: interview.state === "approved" ? approval.data : null,
  };
}

/** What we accept from the comparison. Both sides are quoted from the client's own words. */
export function toConflicts(
  found: { first: number; second: number; problem: string }[],
  lines: ReviewLine[],
): Finding[] {
  const seen = new Set<string>();
  return found
    .flatMap(({ first, second, problem }): Finding[] => {
      const [a, b] = [lines[first - 1], lines[second - 1]];
      const statement = problem.trim();
      const pair = [first, second].sort((x, y) => x - y).join();
      if (!a || !b || a === b || !statement || statement.length > 500 || seen.has(pair)) return [];
      seen.add(pair);
      const evidence = [a, b].flatMap((line) =>
        line.evidence.slice(0, 1).map(({ response, written, quote }) => ({
          response,
          kind: written ? ("written" as const) : ("chosen" as const),
          quote,
        })),
      );
      return [{ item: b.item, classification: "UNRESOLVED", statement, evidence }];
    })
    .slice(0, MAX_CONFLICTS);
}

/** Terra compares all lines once. Without an answer, the review opens without it. */
async function findConflicts(project: string, lines: ReviewLine[]) {
  if (lines.length < 2) return [];
  const result = await askAi({
    project,
    model: "terra",
    purpose: "check_conflicts",
    promptVersion: PROMPT_VERSION,
    instructions: conflictInstructions,
    schema: conflictSchema,
    maxAttempts: 1,
    input: JSON.stringify({
      lines: lines.map(({ item, statement, evidence }, index) => ({
        number: index + 1,
        about: item,
        line: statement.slice(0, 500),
        client_said: evidence.slice(0, 2).map(({ quote }) => quote.slice(0, 300)),
      })),
    }),
  });
  return step("CONTRADICTION_DETECTION", (note) => {
    const kept = result.ok ? toConflicts(result.data.conflicts, lines) : [];
    note({ lines: lines.length, checked: result.ok, kept: kept.length });
    return kept;
  });
}

function check(
  what: string,
  { data, error }: { data: unknown; error: { message: string } | null },
) {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
  return data as "ok" | "stale";
}

/**
 * Gets the review ready: reads the answers that were missed, uses the client's own
 * words for those AI cannot read, and compares all lines once. Safe to run again.
 */
export const prepareReview = (...about: Parameters<typeof prepare>) =>
  traced({ project: about[0], kind: "prepare_review" }, () => prepare(...about));

async function prepare(project: string, user: string, interview: LoadedInterview) {
  const admin = createAdminClient();
  const missed = missedAnswers(interview, await getLines(project));
  if (missed.length > 0) {
    await readMissed(project, user, interview, missed);
    const fresh = await getInterview(admin, project);
    if (!fresh) return "stale";
    const left = missedAnswers(fresh, await getLines(project));
    if (left.length > 0) {
      const adopted = await admin.rpc("adopt_answers", {
        p_project: project,
        p_user: user,
        p_responses: left.map(({ response }) => response!.id),
      });
      if (check("use the answers as they are", adopted) !== "ok") return "stale";
    }
  }
  if (interview.checked) return "ok";
  const conflicts = await findConflicts(project, (await getLines(project)).filter(isLine));
  return check(
    "save the comparison",
    await admin.rpc("finish_check", {
      p_project: project,
      p_user: user,
      p_items: Object.fromEntries(conflicts.map(({ item }) => [item, "conflict"])),
      p_learned: { findings: conflicts, skips: [] },
    }),
  );
}
