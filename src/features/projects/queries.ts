import "server-only";

import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const fields =
  "id, name, type, company, client_role, steps_done, updated_at, discovery_starts!inner(idea)";

// Row level security limits both queries to the signed-in person's projects.

export async function listProjects(supabase: Client) {
  const { data, error } = await supabase
    .from("projects")
    .select(fields)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load projects: ${error.message}`);
  return data.map(({ discovery_starts, ...project }) => ({
    ...project,
    idea: discovery_starts.idea,
  }));
}

/** Null when it does not exist or belongs to someone else. */
export async function getProject(supabase: Client, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await supabase.from("projects").select(fields).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the project: ${error.message}`);
  if (!data) return null;
  const { discovery_starts, ...project } = data;
  return { ...project, idea: discovery_starts.idea };
}

/** The project opened from one emailed link, if this person owns it. */
export async function projectFromStart(supabase: Client, start: string) {
  if (!z.uuid().safeParse(start).success) return null;
  const { data } = await supabase.from("projects").select("id").eq("start_id", start).maybeSingle();
  return data?.id ?? null;
}

/** Where a returning person carries on: straight into their only project, or the list. */
export async function resumePath(supabase: Client) {
  const { data } = await supabase.from("projects").select("id").limit(2);
  return data?.length === 1 ? `/projects/${data[0]!.id}` : "/projects";
}
