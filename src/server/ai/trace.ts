import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Records what happened during one piece of AI work, such as a turn. It only watches:
 * nothing here can change or stop that work. Never pass it anything a client wrote or
 * AI answered. Ids, counts and codes are enough to find the rest.
 */

export type TraceKind =
  | "start_interview"
  | "resume_interview"
  | "turn"
  | "read_edit"
  | "prepare_review"
  | "explain"
  | "summary"
  | "suggestions";
export type Operation =
  | "CONTEXT_RETRIEVAL"
  | "KNOWLEDGE_EXTRACTION"
  | "QUESTION_GENERATION"
  | "QUESTION_VALIDATION"
  | "RESPONSE_INTERPRETATION"
  | "CONTRADICTION_DETECTION"
  | "OUTPUT_VALIDATION"
  | "FINAL_OUTPUT";
type Detail = Record<string, string | number | boolean | null | undefined | string[]>;
type Step = {
  id: string;
  parent: string;
  operation: Operation;
  status: "ok" | "refused" | "failed";
  started: string;
  ms: number;
  detail: Detail;
};
type Trace = { id: string; steps: Step[]; fellBack: boolean };

const running = new AsyncLocalStorage<{ trace: Trace; parent: string }>();

/** Where a call to AI belongs. Empty outside of a trace. */
export const here = () => {
  const now = running.getStore();
  return now ? { trace: now.trace.id, parent: now.parent } : {};
};

/** Marks that AI could not help, and that the client went on without it. */
export function fellBack() {
  const now = running.getStore();
  if (now) now.trace.fellBack = true;
}

const errorName = (error: unknown) => (error instanceof Error ? error.name : "Error").slice(0, 100);

/** Watches one piece of work from start to end. Inside another trace, it becomes part of that. */
export async function traced<T>(
  about: { project: string; kind: TraceKind; response?: string },
  work: () => Promise<T>,
): Promise<T> {
  if (running.getStore()) return work();
  const trace: Trace = { id: randomUUID(), steps: [], fellBack: false };
  const started = new Date();
  const from = performance.now();
  let error: string | undefined;
  try {
    return await running.run({ trace, parent: trace.id }, work);
  } catch (problem) {
    error = errorName(problem);
    throw problem;
  } finally {
    const ending = {
      id: trace.id,
      ...about,
      started: started.toISOString(),
      ms: Math.round(performance.now() - from),
      status: error ? "failed" : trace.fellBack ? "fell_back" : "ok",
      error,
    };
    await later(() => save(ending, trace.steps));
  }
}

/** One step of the work. `note` adds what is worth knowing about it. */
export async function step<T>(
  operation: Operation,
  work: (note: (detail: Detail, refused?: boolean) => void) => Promise<T> | T,
): Promise<T> {
  const now = running.getStore();
  if (!now) return work(() => {});
  const mine: Step = {
    id: randomUUID(),
    parent: now.parent,
    operation,
    status: "ok",
    started: new Date().toISOString(),
    ms: 0,
    detail: {},
  };
  const from = performance.now();
  try {
    return await running.run({ trace: now.trace, parent: mine.id }, async () =>
      work((detail, refused) => {
        Object.assign(mine.detail, detail);
        if (refused) mine.status = "refused";
      }),
    );
  } catch (error) {
    mine.status = "failed";
    mine.detail.error = errorName(error);
    throw error;
  } finally {
    mine.ms = Math.round(performance.now() - from);
    now.trace.steps.push(mine);
  }
}

/** The client does not wait for this. */
async function later(work: () => Promise<void>) {
  try {
    after(work);
  } catch {
    // Outside of a request, such as in a script.
    await work();
  }
}

/** Tries twice. Sending a trace again cannot count it twice. */
async function save(trace: object, steps: Step[]) {
  for (let attempt = 1; ; attempt++) {
    try {
      const { error } = await createAdminClient().rpc("record_ai_trace", {
        p_trace: JSON.parse(JSON.stringify(trace)),
        p_steps: JSON.parse(JSON.stringify(steps)),
      });
      if (!error) return;
      throw new Error(`${error.code}`);
    } catch (error) {
      if (attempt < 2) continue;
      log.error("ai.trace", { error });
      return;
    }
  }
}
