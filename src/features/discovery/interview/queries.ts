import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";
import type { Limits } from "./categories";
import type { Interview, ItemState, ResponseKind } from "./engine";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * The interview with every question so far, or null when there is none or it uses
 * the old questions. Row level security limits it to the owner.
 */
export async function getInterview(supabase: Client, projectId: string) {
  const [session, questions, items, skips] = await Promise.all([
    supabase
      .from("discovery_sessions")
      .select("state, version, bank_version, projects(type), limits, skipped_topics, checked_at")
      .eq("project_id", projectId)
      .gte("bank_version", 2)
      .maybeSingle(),
    supabase
      .from("questions")
      .select(
        "id, sequence, topic, item, text, why, options, option_details, multiple, source, status, responses(id, kind, original_text, chosen, supersedes_id)",
      )
      .eq("project_id", projectId)
      .order("sequence"),
    supabase.from("session_items").select("item, state").eq("project_id", projectId),
    supabase
      .from("category_skips")
      .select("category, reason, kind, quote")
      .eq("project_id", projectId)
      .eq("status", "active")
      .order("created_at"),
  ]);
  const error = session.error ?? questions.error ?? items.error ?? skips.error;
  if (error) throw new Error(`Could not load the interview: ${error.message}`);
  if (!session.data) return null;

  const all = questions.data!.map(
    ({ responses, topic, item, options, option_details, ...question }) => {
      // The current response is the one that nothing replaces.
      const replaced = new Set(responses.map((response) => response.supersedes_id));
      const response = responses.find(({ id }) => !replaced.has(id));
      return {
        ...question,
        category: topic,
        item: item!,
        suggestions: options ?? [],
        details: option_details ?? [],
        response: response
          ? {
              id: response.id,
              kind: response.kind as ResponseKind,
              text: response.original_text ?? "",
              chosen: response.chosen ?? [],
            }
          : null,
        revised: responses.length > 1,
      };
    },
  );
  const rules: Interview = {
    version: session.data.bank_version,
    type: session.data.projects?.type ?? null,
    limits: session.data.limits as Limits,
    asked: all.map(({ category, item }) => ({ category, item })),
    items: Object.fromEntries(items.data!.map(({ item, state }) => [item, state as ItemState])),
    skippedCategories: session.data.skipped_topics,
    notApplicable: skips.data!.map(({ category }) => category),
  };
  return {
    state: session.data.state,
    version: session.data.version,
    /** Whether the answers were compared with each other, for the review. */
    checked: session.data.checked_at !== null,
    rules,
    questions: all,
    /** Topics AI suggested leaving out, with the client's words that led to it. */
    skips: skips.data!,
    open: all.find(({ status }) => status === "open") ?? null,
  };
}

export type LoadedInterview = NonNullable<Awaited<ReturnType<typeof getInterview>>>;
export type InterviewQuestion = LoadedInterview["questions"][number];

/**
 * What we understood so far, newest first, with the client's words behind each line.
 * It reads past row level security, so call it only for a project the person may open.
 */
export async function getDraftLines(projectId: string) {
  const { data, error } = await createAdminClient()
    .from("findings")
    .select("id, item, statement, finding_evidence(response_id, kind, quote)")
    .eq("project_id", projectId)
    .eq("outdated", false)
    .neq("classification", "UNRESOLVED")
    .order("created_at", { ascending: false })
    .limit(6);
  if (error) throw new Error(`Could not load the draft: ${error.message}`);
  return data.map(({ id, item, statement, finding_evidence }) => ({
    id,
    item,
    statement,
    evidence: finding_evidence.map(({ response_id, kind, quote }) => ({
      response: response_id,
      written: kind === "written",
      quote,
    })),
  }));
}
export type DraftLine = Awaited<ReturnType<typeof getDraftLines>>[number];
