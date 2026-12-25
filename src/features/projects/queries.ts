import "server-only";

import { z } from "zod";
import { liveMode, paymentsOn } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const fields =
  "id, name, type, company, client_role, steps_done, updated_at, shared_until, discovery_starts!inner(idea), discovery_sessions(state, bank_version)";

// Row level security limits both queries to the signed-in person's projects.

export async function listProjects(supabase: Client) {
  const [{ data, error }, paid] = await Promise.all([
    supabase.from("projects").select(fields).order("updated_at", { ascending: false }),
    listPaid(supabase),
  ]);
  if (error) throw new Error(`Could not load projects: ${error.message}`);
  return data.map(({ discovery_starts, discovery_sessions, ...project }) => ({
    ...project,
    idea: discovery_starts.idea,
    discovery: discovery_sessions?.state ?? null,
    /** The newest version they paid for, which they can always download again. */
    paid: paid.find(({ project_id }) => project_id === project.id) ?? null,
  }));
}

/** What this person paid for, in the mode we run in, newest version first. */
async function listPaid(supabase: Client) {
  if (!paymentsOn()) return [];
  const { data, error } = await supabase
    .from("payments")
    .select("project_id, version, paid_at")
    .eq("status", "paid")
    .eq("live", liveMode())
    .order("version", { ascending: false });
  if (error) throw new Error(`Could not load the payments: ${error.message}`);
  return data;
}

const DAY_MS = 24 * 60 * 60 * 1_000;

/** A project nobody uses is deleted after a month, so note that somebody did. */
async function noteUse(id: string, last: string) {
  if (Date.now() - Date.parse(last) < DAY_MS) return;
  const { error } = await createAdminClient()
    .from("projects")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) log.error("project.note_use", { error: error.message });
}

/** Null when it does not exist or belongs to someone else. Opening it keeps it for a month. */
export async function getProject(supabase: Client, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await supabase.from("projects").select(fields).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the project: ${error.message}`);
  if (!data) return null;
  await noteUse(data.id, data.updated_at);
  const { discovery_starts, discovery_sessions, ...project } = data;
  return {
    ...project,
    idea: discovery_starts.idea,
    discovery: discovery_sessions?.state ?? null,
    /** The version of the discovery rules its session started with. */
    rules: discovery_sessions?.bank_version ?? null,
  };
}

/** The project opened from one emailed link, if this person owns it. */
export async function projectFromStart(supabase: Client, start: string) {
  if (!z.uuid().safeParse(start).success) return null;
  const { data } = await supabase.from("projects").select("id").eq("start_id", start).maybeSingle();
  return data?.id ?? null;
}

/** Straight to the open question when there is one. */
export const projectPath = (project: { id: string; discovery: string | null }) =>
  `/projects/${project.id}${["in_progress", "thinking"].includes(project.discovery ?? "") ? "/discovery" : ""}`;

/** Where a returning person carries on: straight into their only project, or the list. */
export async function resumePath(supabase: Client) {
  const { data } = await supabase.from("projects").select("id, discovery_sessions(state)").limit(2);
  const [project] = data ?? [];
  if (!project || data!.length > 1) return "/projects";
  return projectPath({ id: project.id, discovery: project.discovery_sessions?.state ?? null });
}
