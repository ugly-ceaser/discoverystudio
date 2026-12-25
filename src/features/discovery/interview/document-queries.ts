import "server-only";

import { createHash } from "node:crypto";
import type { getProject } from "@/features/projects/queries";
import type { createClient } from "@/lib/supabase/server";
import { buildDocument, type DocumentContent } from "./document";
import type { LoadedInterview } from "./queries";
import { getReview } from "./review";
import { getSuggestions, missingParts } from "./suggestions";
import { createAdminClient } from "@/lib/supabase/admin";

type Client = Awaited<ReturnType<typeof createClient>>;
type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;

/** Proves that two pages showed the same content. */
const fingerprintOf = (content: DocumentContent) =>
  createHash("sha256").update(JSON.stringify(content)).digest("hex");

/** Every approved version, newest first. Row level security limits it to the owner. */
export async function listDocuments(supabase: Client, project: string) {
  const { data, error } = await supabase
    .from("documents")
    .select("version, approved_at, approval_id")
    .eq("project_id", project)
    .order("version", { ascending: false });
  if (error) throw new Error(`Could not load the documents: ${error.message}`);
  return data;
}

/** One approved version, exactly as it was approved. */
export async function getSavedDocument(supabase: Client, project: string, version: number) {
  const { data, error } = await supabase
    .from("documents")
    .select("version, approved_at, content")
    .eq("project_id", project)
    .eq("version", version)
    .maybeSingle();
  if (error) throw new Error(`Could not load the document: ${error.message}`);
  return data && { ...data, content: data.content as unknown as DocumentContent };
}

/** The document as it would be approved now. Null until the client approved what we understood. */
export async function assembleDocument(project: Project, interview: LoadedInterview) {
  if (interview.state !== "approved") return null;
  const { approval, topics, ready } = await getReview(project.id, interview);
  if (!approval || !ready) return null;
  // The interview was read as this person, so the project is theirs.
  const admin = createAdminClient();
  const [suggestions, missing, versions] = await Promise.all([
    getSuggestions(admin, project.id),
    missingParts(approval.id),
    admin
      .from("documents")
      .select("version, approved_at")
      .eq("project_id", project.id)
      .order("version"),
  ]);
  if (versions.error) throw new Error(`Could not load the versions: ${versions.error.message}`);
  const content = buildDocument(project, interview, topics, approval.approved_at, {
    suggestions,
    missing,
    history: versions.data.map(({ version, approved_at }) => ({
      version,
      approvedAt: approved_at,
    })),
  });
  return { approval: approval.id, content, fingerprint: fingerprintOf(content) };
}

/** What was decided. Titles and history may change without anyone deciding anything. */
const decided = ({ topics, open }: DocumentContent) =>
  JSON.stringify([
    topics.flatMap(({ lines }) => lines.map(({ id, text }) => [id, text])).sort(),
    open.filter(({ why }) => why === "waiting" || why === "not_prepared").length,
  ]);

/** Whether only our layout changed since a version was approved, and no decision. */
export const sameDecisions = (saved: DocumentContent, now: DocumentContent) =>
  decided(saved) === decided(now);

/** Whether a saved version still says what the project says now. */
export const isCurrent = (
  saved: { approval_id: string },
  content: DocumentContent,
  now: { approval: string; content: DocumentContent },
) =>
  saved.approval_id === now.approval &&
  content.format === now.content.format &&
  decided(content) === decided(now.content) &&
  (["name", "building", "company", "role"] as const).every(
    (key) => content[key] === now.content[key],
  );
