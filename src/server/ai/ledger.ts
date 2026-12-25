import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { TablesUpdate } from "@/lib/supabase/database.types";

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
  /** The client response the call is about. */
  response?: string;
  /** The piece of work it belongs to, and the step it was made in. */
  trace?: string;
  parent?: string;
  attempt: number;
  reasoning: string;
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
    p_about: {
      attempt: call.attempt,
      reasoning: call.reasoning,
      ...(call.response && { response: call.response }),
      ...(call.trace && { trace: call.trace, parent: call.parent }),
    },
  });
  if (error) throw new Error(`Could not reserve an AI call: ${error.message}`);
  return data;
}

export type Ending = {
  outcome: Outcome;
  latencyMs: number;
  usage: Usage | null;
  /** A status and code only. Messages can repeat what the client wrote. */
  error?: string;
};

/**
 * Records how a call ended. The database adds what it cost, from ai_prices. Without
 * usage, the whole reservation still counts.
 */
const settle = (id: string, { outcome, latencyMs, usage, error }: Ending) =>
  update(id, {
    outcome,
    latency_ms: Math.round(latencyMs),
    input_tokens: usage?.input,
    cached_tokens: usage?.cached,
    output_tokens: usage?.output,
    error: error?.slice(0, 100),
  });

/** Records why the backend turned down what a call came back with. */
const refuse = (id: string, reasons: string[]) => update(id, { refused: reasons });

async function update(id: string, values: TablesUpdate<"ai_calls">) {
  const { error } = await createAdminClient().from("ai_calls").update(values).eq("id", id);
  if (error) throw new Error(`Could not record an AI call: ${error.message}`);
}

export const ledger = { reserve, settle, refuse };
export type Ledger = typeof ledger;
