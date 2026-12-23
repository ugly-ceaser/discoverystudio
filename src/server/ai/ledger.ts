import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type Usage = { input: number; cached: number; output: number };
export type Outcome =
  "ok" | "invalid" | "refused" | "incomplete" | "timeout" | "rejected" | "failed";

export type Reservation = {
  project: string;
  purpose: string;
  model: string;
  promptVersion: number;
  tokens: number;
  budget: number;
};

/** Holds tokens before a call. Returns null when the project's budget is spent. */
async function reserve(call: Reservation): Promise<string | null> {
  const { data, error } = await createAdminClient().rpc("reserve_ai_call", {
    p_project: call.project,
    p_purpose: call.purpose,
    p_model: call.model,
    p_prompt_version: call.promptVersion,
    p_tokens: call.tokens,
    p_budget: call.budget,
  });
  if (error) throw new Error(`Could not reserve an AI call: ${error.message}`);
  return data;
}

/** Records how a call ended. Without usage, the whole reservation still counts. */
async function settle(id: string, outcome: Outcome, latencyMs: number, usage: Usage | null) {
  const { error } = await createAdminClient()
    .from("ai_calls")
    .update({
      outcome,
      latency_ms: Math.round(latencyMs),
      input_tokens: usage?.input,
      cached_tokens: usage?.cached,
      output_tokens: usage?.output,
    })
    .eq("id", id);
  if (error) throw new Error(`Could not record an AI call: ${error.message}`);
}

export const ledger = { reserve, settle };
export type Ledger = typeof ledger;
