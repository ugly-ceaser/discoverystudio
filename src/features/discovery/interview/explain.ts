import "server-only";

import type { getProject } from "@/features/projects/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { askAi } from "@/server/ai/ask";
import { step, traced } from "@/server/ai/trace";
import { findCategory, titleOf } from "./categories";
import { explainInstructions, explainSchema, PROMPT_VERSION } from "./prompts";
import type { InterviewQuestion } from "./queries";
import type { ExplainInput } from "./schema";

type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;

/** For one project. Leaves most of its AI budget for the interview itself. */
const MAX_EXPLANATIONS = 40;

/**
 * Answers something the client asks about a question. It is help, not an answer: nothing
 * is saved, no question is used up and nothing here can become a requirement.
 */
export const explainQuestion = (...about: Parameters<typeof answer>) =>
  traced({ project: about[0].id, kind: "explain" }, () => answer(...about));

async function answer(
  project: Project,
  question: InterviewQuestion,
  { ask, earlier }: Pick<ExplainInput, "ask" | "earlier">,
): Promise<{ status: "ok"; answer: string } | { status: "limited" | "failed" }> {
  const { count, error } = await createAdminClient()
    .from("ai_calls")
    .select("id", { count: "exact", head: true })
    .eq("project_id", project.id)
    .eq("purpose", "explain_question");
  if (error) throw new Error(`Could not count the explanations: ${error.message}`);
  if ((count ?? 0) >= MAX_EXPLANATIONS) return { status: "limited" };

  const result = await askAi({
    project: project.id,
    purpose: "explain_question",
    promptVersion: PROMPT_VERSION,
    instructions: explainInstructions,
    schema: explainSchema,
    input: JSON.stringify({
      project: { name: project.name, building: project.type, idea: project.idea.slice(0, 2_000) },
      topic: `${findCategory(question.category)?.title}: ${titleOf(question.item)}`,
      question: question.text,
      why: question.why,
      options: question.suggestions.map((label, index) => ({
        label,
        meaning: question.details[index] ?? "",
      })),
      earlier,
      client_asks: ask,
    }),
  });
  const text = result.ok ? result.data.answer.trim() : "";
  // Shown as plain text, but a link would still look like ours.
  const usable = text !== "" && text.length <= 1_000 && !/https?:|www\./i.test(text);
  await step("OUTPUT_VALIDATION", (note) => note({ question: question.id }, !usable));
  return usable ? { status: "ok", answer: text } : { status: "failed" };
}
