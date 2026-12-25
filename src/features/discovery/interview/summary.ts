import "server-only";

import { createHash } from "node:crypto";
import { PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import type { getProject } from "@/features/projects/queries";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { askAi } from "@/server/ai/ask";
import { fellBack, step, traced } from "@/server/ai/trace";
import type { Discovery } from "../queries";
import { topicGroups } from "../topics";
import { PROMPT_VERSION, summaryInstructions, summarySchema } from "./prompts";
import type { LoadedInterview } from "./queries";
import { getReview, type ReviewTopic } from "./review";

/**
 * A short, plain description of the product for the project page. It is not the PRD:
 * nobody approves it, and nothing in it can become a requirement.
 */

type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;
/** What the client told us about one topic. */
export type SummaryTopic = { key: string; title: string; facts: string[] };
export type Summary = {
  intro: string | null;
  paragraphs: { key: string; title: string; text: string }[];
};

/** For one project. Leaves most of its AI budget for the interview itself. */
const MAX_SUMMARIES = 30;

/** What is still unclear is left out, because the summary must not settle it. */
export const topicsOf = (topics: Pick<ReviewTopic, "key" | "title" | "lines">[]): SummaryTopic[] =>
  topics
    .filter(({ lines }) => lines.length > 0)
    .map(({ key, title, lines }) => ({ key, title, facts: lines.map((line) => line.statement) }));

/** The same for a session with the old questions, whose answers nobody turned into lines. */
export const oldTopicsOf = (questions: Discovery["questions"]): SummaryTopic[] =>
  topicGroups
    .flatMap(({ topics }) => topics)
    .map(({ key, title }) => ({
      key,
      title,
      facts: questions.flatMap(({ topic, text, answer }) =>
        topic === key && answer?.text ? [`${text} ${answer.text}`] : [],
      ),
    }))
    .filter(({ facts }) => facts.length > 0);

const numbersIn = (text: string) => text.match(/\d+/g) ?? [];

/**
 * Keeps only what we can stand behind: known topics in our order, plain text, and no
 * number that the client never gave. Null when a topic was forgotten or anything is wrong.
 */
export function checkSummary(
  written: { intro: string; paragraphs: { topic: string; text: string }[] },
  topics: SummaryTopic[],
  known: string,
): Summary | null {
  const numbers = new Set(numbersIn([known, ...topics.flatMap(({ facts }) => facts)].join(" ")));
  const fine = (text: string, limit: number) =>
    text.length > 0 &&
    text.length <= limit &&
    !/https?:|www\./i.test(text) &&
    numbersIn(text).every((number) => numbers.has(number));
  const intro = written.intro.trim();
  const paragraphs: Summary["paragraphs"] = [];
  for (const { key, title } of topics) {
    const text = written.paragraphs.find(({ topic }) => topic === key)?.text.trim();
    // Empty means that there was nothing to say about it.
    if (text === undefined || (text && !fine(text, 700))) return null;
    if (text) paragraphs.push({ key, title, text });
  }
  return fine(intro, 400) && paragraphs.length > 0 ? { intro, paragraphs } : null;
}

/** Without AI, the lines we understood are put one after the other. */
const plainSummary = (topics: SummaryTopic[]): Summary => ({
  intro: null,
  paragraphs: topics.map(({ key, title, facts }) => ({
    key,
    title,
    text: facts
      .map((fact) => (/[.!?…]$/.test(fact.trim()) ? fact.trim() : `${fact.trim()}.`))
      .join(" "),
  })),
});

/** Null when there is nothing to describe yet. Call it only for a project the person may open. */
export async function getSummary(
  project: Project,
  interview: LoadedInterview | null,
  old: Discovery | null,
): Promise<Summary | null> {
  const topics = interview
    ? topicsOf((await getReview(project.id, interview)).topics)
    : oldTopicsOf(old?.questions ?? []);
  if (topics.length === 0) return null;

  const input = JSON.stringify({
    project: {
      name: project.name,
      building: PROJECT_TYPES[project.type as ProjectType],
      idea: project.idea.slice(0, 2_000),
    },
    topics: topics.map(({ key, title, facts }) => ({
      topic: key,
      title,
      facts: facts.map((fact) => fact.slice(0, 600)),
    })),
  });
  const written = await writtenSummary(project, topics, input);
  // Old answers stand in the client's own voice, which would not read as a description.
  return written ?? (interview ? plainSummary(topics) : null);
}

async function writtenSummary(project: Project, topics: SummaryTopic[], input: string) {
  const admin = createAdminClient();
  const basis = createHash("sha256").update(`${PROMPT_VERSION}${input}`).digest("hex");
  try {
    const [saved, calls] = await Promise.all([
      admin
        .from("project_summaries")
        .select("basis, content")
        .eq("project_id", project.id)
        .maybeSingle(),
      admin
        .from("ai_calls")
        .select("id", { count: "exact", head: true })
        .eq("project_id", project.id)
        .eq("purpose", "write_summary"),
    ]);
    const error = saved.error ?? calls.error;
    if (error) throw new Error(`Could not load the summary: ${error.message}`);
    if (saved.data?.basis === basis) return saved.data.content as unknown as Summary;
    if ((calls.count ?? 0) >= MAX_SUMMARIES) return null;

    const summary = await traced({ project: project.id, kind: "summary" }, async () => {
      const result = await askAi({
        project: project.id,
        purpose: "write_summary",
        promptVersion: PROMPT_VERSION,
        instructions: summaryInstructions,
        schema: summarySchema,
        input,
        maxAttempts: 1,
      });
      const checked = await step("OUTPUT_VALIDATION", (note) => {
        const kept = result.ok
          ? checkSummary(result.data, topics, `${project.name} ${project.idea}`)
          : null;
        note({ topics: topics.length }, !kept);
        return kept;
      });
      if (!checked) fellBack();
      return checked;
    });
    if (!summary) return null;
    const { error: failed } = await admin.from("project_summaries").upsert({
      project_id: project.id,
      basis,
      content: summary,
      written_at: new Date().toISOString(),
    });
    if (failed) throw new Error(`Could not save the summary: ${failed.message}`);
    return summary;
  } catch (error) {
    // The page works without it.
    log.error("project.summary", { error });
    return null;
  }
}
