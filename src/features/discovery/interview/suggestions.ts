import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { getProject } from "@/features/projects/queries";
import { askAi } from "@/server/ai/ask";
import { fellBack, step, traced } from "@/server/ai/trace";
import { titleOf } from "./categories";
import { master, sectionsFor, suggestionParts, type PartKey } from "./master";
import {
  PROMPT_VERSION,
  suggestionInstructions,
  suggestionSchema,
  type DraftSuggestion,
} from "./prompts";
import type { LoadedInterview } from "./queries";
import { getReview, type ReviewTopic } from "./review";

/**
 * What we suggest where a client cannot be expected to know the answer. AI writes it
 * from approved lines, and only the client's decision brings it into the PRD.
 */

type Client = Awaited<ReturnType<typeof createClient>>;
type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;

/** For one project, counting tries that failed. Changing the answers may need new ones. */
const MAX_CALLS = 40;

const place = (section: string) => master.findIndex(({ key }) => key === section);

/** Every suggestion that still follows from what was approved, in the order of the PRD. */
export async function getSuggestions(supabase: Client, project: string) {
  const { data, error } = await supabase
    .from("suggestions")
    .select("id, section, title, statement, means, based_on, status, own_words")
    .eq("project_id", project)
    .eq("outdated", false)
    .order("created_at")
    .order("position");
  if (error) throw new Error(`Could not load the suggestions: ${error.message}`);
  return data
    .map((row) => ({ ...row, status: row.status as "waiting" | "accepted" | "refused" }))
    .sort((a, b) => place(a.section) - place(b.section));
}
export type Suggestion = Awaited<ReturnType<typeof getSuggestions>>[number];

/** The groups that still have to be written for this approval. */
export async function missingParts(approval: string): Promise<PartKey[]> {
  const { data, error } = await createAdminClient()
    .from("suggestion_runs")
    .select("part")
    .eq("approval_id", approval);
  if (error) throw new Error(`Could not load the suggestions: ${error.message}`);
  return suggestionParts
    .map(({ key }) => key)
    .filter((key) => !data.some(({ part }) => part === key));
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Where a figure of our own would read as a promise that nobody made. */
const NO_FIGURES = ["performance", "reliability", "backup", "security", "acceptance", "testing"];
const figures = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? [];

/** What we accept from AI. Everything else is dropped without a trace in the PRD. */
export function checkSuggestions(
  drafts: DraftSuggestion[],
  part: PartKey,
  type: string | null,
  lines: { id: string; statement: string }[],
  existing: { section: string; title: string }[],
) {
  const seen = new Set(existing.map(({ section, title }) => `${section} ${plain(title)}`));
  const counts = new Map<string, number>();
  for (const { section } of existing) counts.set(section, (counts.get(section) ?? 0) + 1);
  return drafts.flatMap((draft) => {
    const section = sectionsFor(type).find(({ key }) => key === draft.section);
    const [title, statement, means] = [draft.title, draft.statement, draft.means].map((text) =>
      text.trim(),
    ) as [string, string, string];
    const based = [...new Set(draft.based_on)].flatMap((number) => lines[number - 1]?.id ?? []);
    const id = `${draft.section} ${plain(title)}`;
    const count = counts.get(draft.section) ?? 0;
    const approved = new Set(lines.flatMap(({ statement }) => figures(statement)));
    const invented =
      NO_FIGURES.includes(draft.section) &&
      figures(`${title} ${statement} ${means}`).some((figure) => !approved.has(figure));
    if (
      section?.suggest?.part !== part ||
      count >= section.suggest.max ||
      seen.has(id) ||
      based.length === 0 ||
      invented ||
      !title ||
      title.length > 120 ||
      !statement ||
      statement.length > 1_000 ||
      !means ||
      means.length > 500 ||
      /https?:|www\.|[<>]/i.test([title, statement, means].join(" "))
    )
      return [];
    seen.add(id);
    counts.set(draft.section, count + 1);
    return [{ section: section.key, title, statement, means, based_on: based }];
  });
}

const approvedLines = (topics: ReviewTopic[]) => topics.flatMap(({ lines }) => lines);

/** Writes the groups that are missing. "failed" when AI could not write all of them. */
export const prepareSuggestions = (...about: Parameters<typeof prepare>) =>
  traced({ project: about[0].id, kind: "suggestions" }, () => prepare(...about));

async function prepare(
  project: Project,
  user: string,
  interview: LoadedInterview,
): Promise<"ok" | "stale" | "failed"> {
  const { approval, topics } = await getReview(project.id, interview);
  if (!approval) return "stale";
  const admin = createAdminClient();
  const [missing, existing, calls] = await Promise.all([
    missingParts(approval.id),
    getSuggestions(admin, project.id),
    admin
      .from("ai_calls")
      .select("id", { count: "exact", head: true })
      .eq("project_id", project.id)
      .eq("purpose", "suggest"),
  ]);
  if (calls.error) throw new Error(`Could not count the AI calls: ${calls.error.message}`);
  if (missing.length === 0) return "ok";
  if ((calls.count ?? 0) + missing.length > MAX_CALLS) return "failed";

  const type = interview.rules.type;
  const lines = approvedLines(topics);
  const undecided = topics.flatMap(({ points, unsure, unclear, notDiscussed }) => [
    ...points.map(({ statement }) => statement),
    ...[...unsure, ...unclear, ...notDiscussed].map(({ key }) => titleOf(key)),
  ]);
  const results = await Promise.all(
    missing.map(async (part) => {
      const sections = sectionsFor(type).filter(({ suggest }) => suggest?.part === part);
      const mine = existing.filter(({ section }) => sections.some(({ key }) => key === section));
      const result = await askAi({
        project: project.id,
        purpose: "suggest",
        promptVersion: PROMPT_VERSION,
        instructions: suggestionInstructions,
        schema: suggestionSchema,
        long: true,
        input: JSON.stringify({
          project: {
            name: project.name,
            building: type,
            idea: project.idea.slice(0, 2_000),
          },
          approved: lines.map(({ item, statement }, index) => ({
            number: index + 1,
            about: titleOf(item),
            line: statement.slice(0, 600),
          })),
          undecided: undecided.map((text) => text.slice(0, 300)),
          sections: sections.map(({ key, title, suggest }) => ({
            section: key,
            title,
            at_most: suggest!.max,
            write: suggest!.guide,
          })),
          already: mine.map(({ section, title, status }) => ({ section, title, status })),
        }),
      });
      if (!result.ok) {
        fellBack();
        return "failed";
      }
      const kept = await step("OUTPUT_VALIDATION", (note) => {
        const { suggestions } = result.data;
        const accepted = checkSuggestions(suggestions, part, type, lines, mine);
        note({ part, proposed: suggestions.length, kept: accepted.length });
        return accepted;
      });
      const { data, error } = await admin.rpc("save_suggestions", {
        p_project: project.id,
        p_user: user,
        p_approval: approval.id,
        p_part: part,
        p_items: kept,
      });
      if (error) throw new Error(`Could not save the suggestions: ${error.message}`);
      return data as "ok" | "stale";
    }),
  );
  return results.find((one) => one === "stale") ?? results.find((one) => one !== "ok") ?? "ok";
}
