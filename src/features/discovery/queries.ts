import "server-only";

import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** The session with every question so far. Row level security limits it to the owner. */
export async function getDiscovery(supabase: Client, projectId: string) {
  const [session, questions] = await Promise.all([
    supabase
      .from("discovery_sessions")
      .select("state, version, question_count, max_questions, skipped_topics")
      .eq("project_id", projectId)
      .maybeSingle(),
    supabase
      .from("questions")
      .select(
        "id, sequence, topic, bank_key, text, hint, options, status, responses(id, original_text, supersedes_id)",
      )
      .eq("project_id", projectId)
      .order("sequence"),
  ]);
  const error = session.error ?? questions.error;
  if (error) throw new Error(`Could not load discovery: ${error.message}`);
  if (!session.data) return null;

  return {
    session: session.data,
    questions: questions.data!.map(({ responses, ...question }) => {
      // The current answer is the one that nothing replaces.
      const replaced = new Set(responses.map((response) => response.supersedes_id));
      const answer = responses.find((response) => !replaced.has(response.id));
      return {
        ...question,
        // Only the interview, which has its own flow, leaves these empty.
        bank_key: question.bank_key ?? "",
        answer: answer ? { id: answer.id, text: answer.original_text ?? "" } : null,
        corrected: responses.length > 1,
      };
    }),
  };
}

export type Discovery = NonNullable<Awaited<ReturnType<typeof getDiscovery>>>;
export type AskedQuestion = Discovery["questions"][number];
