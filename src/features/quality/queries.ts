import "server-only";

import { z } from "zod";
import { containing, PAGE_SIZE, type ListQuery } from "@/features/admin/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/supabase/database.types";
import saved from "../../../quality/report.json";
import { cases } from "./cases";
import type { Verdict } from "./labels";
import type { Comparison, Report, Status } from "./score";

/** For admins only: call requireAdmin() first. Nothing here holds what a client wrote. */

export const PERIODS = { "7": "7 days", "30": "30 days", "90": "90 days" };
export type Period = keyof typeof PERIODS;
export const periodOf = (value: unknown): Period =>
  typeof value === "string" && Object.hasOwn(PERIODS, value) ? (value as Period) : "30";

export type Numbers = {
  work: number;
  fell_back: number;
  failed: number;
  turns: number;
  turn_ms: number | null;
  turn_slow_ms: number | null;
  calls: number;
  cost: number;
  unpriced: number;
  approved_projects: number;
  approved_lines: number;
  approved_cost: number;
  kinds: { kind: string; times: number; without_ai: number; ms: number; slow_ms: number }[];
  rules: { rule: string; checked: number; projects: number }[];
  refused: { reason: string; times: number }[];
  versions: {
    model: string;
    prompt_version: number;
    calls: number;
    failed: number;
    refused: number;
    ms: number | null;
    cost: number;
  }[];
};

/** The last days, and as many before them. */
export async function getNumbers(period: Period) {
  const length = Number(period) * 86_400_000;
  const end = Date.now();
  const load = async (from: number, to: number) => {
    const { data, error } = await createAdminClient().rpc("admin_ai_quality", {
      p_from: new Date(from).toISOString(),
      p_to: new Date(to).toISOString(),
    });
    if (error) throw new Error(`Could not load the AI numbers: ${error.message}`);
    return data as unknown as Numbers;
  };
  const [now, before] = await Promise.all([
    load(end - length, end),
    load(end - 2 * length, end - length),
  ]);
  return { now, before };
}

export const TRACE_FILTERS = {
  broken: "Broke a rule",
  fell_back: "Went on without AI",
  failed: "Failed",
};
export type TraceRow = {
  id: string;
  project_id: string;
  name: string | null;
  kind: string;
  status: "ok" | "fell_back" | "failed";
  started_at: string;
  duration_ms: number;
  error: string | null;
  calls: number;
  cost: number;
  broken: number;
};

export async function listTraces(query: ListQuery) {
  const { search, filter, page } = query;
  let rows = createAdminClient().from("admin_ai_traces").select("*", { count: "exact" });
  if (search) rows = rows.ilike("name", containing(search));
  if (filter === "broken") rows = rows.gt("broken", 0);
  else if (filter) rows = rows.eq("status", filter);
  const { data, count, error } = await rows
    .order("started_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // A page after the last one.
  if (error?.code === "PGRST103") return { rows: [], total: 0 };
  if (error) throw new Error(`Could not load the AI work: ${error.message}`);
  return { rows: data as TraceRow[], total: count ?? 0 };
}

export async function getTrace(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const db = createAdminClient();
  const [trace, steps, calls, checks] = await Promise.all([
    db.from("admin_ai_traces").select("*").eq("id", id).maybeSingle(),
    db.from("ai_steps").select("*").eq("trace_id", id).order("started_at"),
    db.from("ai_calls").select("*").eq("trace_id", id).order("created_at"),
    db.from("ai_checks").select("rule, passed, found").eq("trace_id", id).order("rule"),
  ]);
  const error = trace.error ?? steps.error ?? calls.error ?? checks.error;
  if (error) throw new Error(`Could not load the AI work: ${error.message}`);
  if (!trace.data) return null;
  return {
    trace: trace.data as TraceRow,
    steps: steps.data!,
    calls: calls.data!,
    checks: checks.data!,
  };
}

/** The run of the lab that this version of the app was released with. */
export const report = saved as unknown as Report & { comparison: Comparison };
export const labCase = (id: string) => cases.find((one) => one.id === id);

export type Review = Omit<Tables<"ai_reviews">, "verdict" | "status"> & {
  verdict: Verdict;
  status: Status;
};
export async function listReviews() {
  const { data, error } = await createAdminClient()
    .from("ai_reviews")
    .select("*")
    .eq("run_at", report.at)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load the opinions: ${error.message}`);
  return data as Review[];
}

/**
 * How often people and the lab say the same. Only somebody's newest opinion on a case
 * counts, and a case the lab could not decide says nothing.
 */
export function agreement(reviews: Pick<Review, "case_id" | "admin_id" | "verdict" | "status">[]) {
  const newest = new Map<string, (typeof reviews)[number]>();
  for (const one of reviews) {
    const key = `${one.case_id} ${one.admin_id}`;
    if (!newest.has(key)) newest.set(key, one);
  }
  const decided = [...newest.values()].filter(({ status }) =>
    ["PASSED", "FAILED"].includes(status),
  );
  return {
    opinions: decided.length,
    same: decided.filter(({ verdict, status }) => (verdict === "CORRECT") === (status === "PASSED"))
      .length,
  };
}
