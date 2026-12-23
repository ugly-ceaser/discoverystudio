import "server-only";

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
      .select("state, version, limits, skipped_topics")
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
    limits: session.data.limits as Limits,
    asked: all.map(({ category, item }) => ({ category, item })),
    items: Object.fromEntries(items.data!.map(({ item, state }) => [item, state as ItemState])),
    skippedCategories: session.data.skipped_topics,
    notApplicable: skips.data!.map(({ category }) => category),
  };
  return {
    state: session.data.state,
    version: session.data.version,
    rules,
    questions: all,
    /** Topics AI suggested leaving out, with the client's words that led to it. */
    skips: skips.data!,
    open: all.find(({ status }) => status === "open") ?? null,
  };
}

export type LoadedInterview = NonNullable<Awaited<ReturnType<typeof getInterview>>>;
export type InterviewQuestion = LoadedInterview["questions"][number];
