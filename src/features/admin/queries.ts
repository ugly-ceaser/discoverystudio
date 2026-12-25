import "server-only";

import { z } from "zod";
import { liveMode, paymentsOn } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/supabase/database.types";

/** Everything here reads past row level security. Call requireAdmin() first. */

export const PAGE_SIZE = 25;
export type ListQuery = { search: string; filter: string; page: number };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

/** What an address asks for. Anything it cannot mean is ignored. */
export function listQuery(
  params: Record<string, string | string[] | undefined>,
  filters: Record<string, string> = {},
): ListQuery {
  const page = Number(one(params.page));
  return {
    search: one(params.q).trim().slice(0, 100),
    filter: Object.hasOwn(filters, one(params.show)) ? one(params.show) : "",
    page: Number.isInteger(page) && page > 0 && page < 100_000 ? page : 1,
  };
}

/** Matches the words as they were typed, wherever they are. */
export const containing = (search: string) => `%${search.replace(/[\\%_]/g, "\\$&")}%`;

const range = ({ page }: ListQuery) =>
  [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1] as [number, number];

/** The database cannot promise that columns of a view are filled. Ours are. */
type Filled<T, Empty extends keyof T = never> = {
  [K in keyof T]: K extends Empty ? T[K] : NonNullable<T[K]>;
};
type Page<T> = { rows: T[]; total: number };

function pageOf<T>(
  {
    data,
    count,
    error,
  }: { data: unknown; count: number | null; error: { code?: string; message: string } | null },
  what: string,
): Page<T> {
  // A page after the last one.
  if (error?.code === "PGRST103") return { rows: [], total: 0 };
  if (error) throw new Error(`Could not load the ${what}: ${error.message}`);
  return { rows: data as T[], total: count ?? 0 };
}

export const STAGES = {
  setup: "Setting up",
  ready: "Not started",
  in_progress: "Answering",
  paused: "Paused",
  review: "Checking answers",
  approved: "Answers approved",
  documented: "Document approved",
  paid: "Paid",
} as const;
export type Stage = keyof typeof STAGES;

/** What an admin may always see. Nothing the client wrote is in here but the name. */
export type AdminProject = Omit<
  Filled<Tables<"admin_projects">, "name" | "shared_until">,
  "stage"
> & { stage: Stage };

export async function listProjects(query: ListQuery) {
  let rows = createAdminClient().from("admin_projects").select("*", { count: "exact" });
  if (query.search) rows = rows.ilike("search", containing(query.search));
  if (query.filter) rows = rows.eq("stage", query.filter);
  return pageOf<AdminProject>(
    await rows
      .order("updated_at", { ascending: false })
      .order("id")
      .range(...range(query)),
    "projects",
  );
}

export async function getAdminProject(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await createAdminClient()
    .from("admin_projects")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the project: ${error.message}`);
  return data as AdminProject | null;
}

/**
 * Opens what the client wrote, and keeps a record that the client can see. Null unless the
 * client allows it now. Nothing else may show an admin an idea, an answer or a document.
 */
export async function openShared(project: string, admin: { id: string; email: string }) {
  const db = createAdminClient();
  const allowed = await db.rpc("admin_open_project", {
    p_project: project,
    p_admin: admin.id,
    p_email: admin.email,
  });
  if (allowed.error) throw new Error(`Could not open the project: ${allowed.error.message}`);
  if (!allowed.data) return null;
  const { data, error } = await db
    .from("projects")
    .select("type, company, discovery_starts!inner(idea)")
    .eq("id", project)
    .single();
  if (error) throw new Error(`Could not load the project: ${error.message}`);
  return { type: data.type, company: data.company, idea: data.discovery_starts.idea };
}

export const CLIENT_FILTERS = { unopened: "Never opened their link", paid: "Paid" };
export type AdminClientRow = Filled<Tables<"admin_clients">>;

export async function listClients(query: ListQuery) {
  let rows = createAdminClient().from("admin_clients").select("*", { count: "exact" });
  if (query.search) rows = rows.ilike("email", containing(query.search));
  if (query.filter === "unopened") rows = rows.eq("opened", false);
  if (query.filter === "paid") rows = rows.gt("paid", 0);
  return pageOf<AdminClientRow>(
    await rows
      .order("last_at", { ascending: false })
      .order("email")
      .range(...range(query)),
    "clients",
  );
}

export const PAYMENT_FILTERS = {
  paid: "Paid",
  started: "Not finished",
  failed: "Failed",
  unsent: "Paid, email not sent",
};
export type AdminPayment = Filled<
  Tables<"admin_payments">,
  "paid_at" | "emailed_at" | "project_id" | "name" | "email"
>;

export async function listPayments(query: ListQuery) {
  let rows = createAdminClient().from("admin_payments").select("*", { count: "exact" });
  if (query.search) rows = rows.ilike("search", containing(query.search));
  if (query.filter === "unsent") rows = rows.eq("status", "paid").is("emailed_at", null);
  else if (query.filter) rows = rows.eq("status", query.filter);
  return pageOf<AdminPayment>(
    await rows
      .order("created_at", { ascending: false })
      .order("id")
      .range(...range(query)),
    "payments",
  );
}

export async function listMessages(query: ListQuery) {
  let rows = createAdminClient()
    .from("enquiries")
    .select("id, name, email, message, created_at, sent_at", { count: "exact" });
  if (query.search) rows = rows.ilike("message", containing(query.search));
  return pageOf<
    Pick<Tables<"enquiries">, "id" | "name" | "email" | "message" | "created_at" | "sent_at">
  >(
    await rows
      .order("created_at", { ascending: false })
      .order("id")
      .range(...range(query)),
    "messages",
  );
}

export type AdminAction = Tables<"admin_actions">;

export async function listActions(query: ListQuery) {
  return pageOf<AdminAction>(
    await createAdminClient()
      .from("admin_actions")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id")
      .range(...range(query)),
    "log",
  );
}

/** Every time the price changed, newest first. */
export async function listPriceChanges() {
  const { data, error } = await createAdminClient()
    .from("admin_actions")
    .select("*")
    .eq("action", "set_price")
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);
  if (error) throw new Error(`Could not load the price changes: ${error.message}`);
  return data;
}

export type AiUse = {
  purpose: string;
  calls: number;
  failed: number;
  tokens: number;
  cost: number;
};
type Counts = Record<"ideas" | "opened" | "started" | "finished" | "documented" | "paid", number>;
export type Overview = Counts & {
  payments: { count: number; usd_cents: number; amount: number };
  ai: AiUse[];
};
export type Problem = {
  kind: "link_email" | "enquiry_email" | "document_email" | "ai";
  project_id: string | null;
  email: string;
  name: string | null;
  times: number;
  at: string;
};

export async function getOverview() {
  const admin = createAdminClient();
  const live = paymentsOn() && liveMode();
  const [numbers, problems] = await Promise.all([
    admin.rpc("admin_overview", { p_live: live }),
    admin
      .from("admin_problems")
      .select("*", { count: "exact" })
      // Emails first. Somebody is waiting for those.
      .order("kind", { ascending: false })
      .order("at", { ascending: false })
      .limit(20),
  ]);
  if (numbers.error) throw new Error(`Could not load the overview: ${numbers.error.message}`);
  return {
    live,
    numbers: numbers.data as unknown as Overview,
    problems: pageOf<Problem>(problems, "problems"),
  };
}

/** The money, documents, AI use and admin actions of one project. */
export async function getProjectRecords(project: string) {
  const admin = createAdminClient();
  const [documents, payments, ai, actions, session] = await Promise.all([
    admin
      .from("documents")
      .select("version, approved_at")
      .eq("project_id", project)
      .order("version", { ascending: false }),
    admin
      .from("admin_payments")
      .select("*")
      .eq("project_id", project)
      .order("created_at", { ascending: false }),
    admin
      .from("admin_ai_usage")
      .select("purpose, calls, failed, tokens, cost")
      .eq("project_id", project)
      .order("cost", { ascending: false }),
    admin
      .from("admin_actions")
      .select("*")
      .eq("project_id", project)
      .order("created_at", { ascending: false }),
    admin
      .from("discovery_sessions")
      .select("state, version")
      .eq("project_id", project)
      .gte("bank_version", 2)
      .maybeSingle(),
  ]);
  const error = documents.error ?? payments.error ?? ai.error ?? actions.error ?? session.error;
  if (error) throw new Error(`Could not load the records: ${error.message}`);
  return {
    documents: documents.data!,
    payments: payments.data as AdminPayment[],
    ai: ai.data as AiUse[],
    actions: actions.data!,
    session: session.data,
  };
}
