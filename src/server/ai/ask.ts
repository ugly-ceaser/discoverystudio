import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { openAiKey } from "@/lib/env";
import { log } from "@/lib/log";
import { AI } from "./config";
import { ledger as database, type Ledger, type Outcome, type Usage } from "./ledger";

export type AiRequest<T extends z.ZodType> = {
  project: string;
  /** Luna unless the task needs Terra. */
  model?: keyof typeof AI.models;
  /** Short name for the call log, such as "analyse_answer". */
  purpose: string;
  /** Raise it when the instructions or schema change. */
  promptVersion: number;
  /** Our fixed instructions. Never put a client's words here. */
  instructions: string;
  /** Client words and other data. */
  input: string;
  /** Must be an object with no optional fields. Use nullable instead. */
  schema: T;
};

export type AiFailure = "off" | "too_long" | "budget" | Exclude<Outcome, "ok">;
export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFailure };

type Attempt<T> = { usage: Usage | null; retry: boolean } & (
  { outcome: "ok"; data: T } | { outcome: Exclude<Outcome, "ok"> }
);

const NOTHING_USED: Usage = { input: 0, cached: 0, output: 0 };

/**
 * The only way the app talks to OpenAI. It never throws: callers carry on
 * without AI when `ok` is false.
 */
export async function askAi<T extends z.ZodType>(
  request: AiRequest<T>,
  deps: { client?: OpenAI; ledger?: Ledger } = {},
): Promise<AiResult<z.infer<T>>> {
  const { project, purpose, promptVersion } = request;
  const model = AI.models[request.model ?? "luna"];
  const ledger = deps.ledger ?? database;
  const started = performance.now();
  const timeLeft = () => AI.deadlineMs - (performance.now() - started);

  try {
    const client = deps.client ?? createClient();
    if (!client) return { ok: false, reason: "off" };

    const format = zodTextFormat(request.schema, purpose);
    // A token is at least one byte, so bytes are a safe upper limit for tokens.
    const inputBytes = Buffer.byteLength(
      request.instructions + request.input + JSON.stringify(format),
    );
    if (inputBytes > AI.maxInputBytes) return { ok: false, reason: "too_long" };

    let reason: AiFailure = "failed";
    for (let attempt = 1; attempt <= AI.maxAttempts; attempt++) {
      if (attempt > 1) {
        await new Promise((resolve) => setTimeout(resolve, AI.retryDelayMs));
        if (timeLeft() < AI.minAttemptMs) break;
      }
      const id = await ledger.reserve({
        project,
        purpose,
        model,
        promptVersion,
        tokens: inputBytes + AI.maxOutputTokens,
        budget: AI.projectTokenBudget,
      });
      if (!id) return { ok: false, reason: attempt === 1 ? "budget" : reason };

      const sent = performance.now();
      const result = await send(client, request, model, format, Math.min(AI.attemptMs, timeLeft()));
      const latency = performance.now() - sent;
      try {
        await ledger.settle(id, result.outcome, latency, result.usage);
      } catch (error) {
        // The reservation still counts, so the budget stays safe.
        log.error("ai.settle", { error, purpose });
      }
      if (result.outcome === "ok") return { ok: true, data: result.data };
      reason = result.outcome;
      if (!result.retry) break;
    }
    return { ok: false, reason };
  } catch (error) {
    log.error("ai.ask", { error, purpose });
    return { ok: false, reason: "failed" };
  }
}

function createClient() {
  const apiKey = openAiKey();
  // Retries are counted and budgeted here, so the SDK must not add its own.
  // Its own logging could print client answers, so it stays off.
  return apiKey ? new OpenAI({ apiKey, maxRetries: 0, logLevel: "off" }) : null;
}

async function send<T extends z.ZodType>(
  client: OpenAI,
  { instructions, input, schema, purpose }: AiRequest<T>,
  model: string,
  format: ReturnType<typeof zodTextFormat>,
  limitMs: number,
): Promise<Attempt<z.infer<T>>> {
  // The SDK accepts whole milliseconds only.
  const timeout = Math.max(1, Math.ceil(limitMs));
  let response: OpenAI.Responses.Response;
  try {
    response = await client.responses.create(
      {
        model,
        instructions,
        input,
        text: { format },
        reasoning: { effort: AI.reasoning },
        max_output_tokens: AI.maxOutputTokens,
        // OpenAI keeps responses for later use unless this is false.
        store: false,
      },
      // The signal also covers reading the reply, which the SDK timeout may not.
      { timeout, maxRetries: 0, signal: AbortSignal.timeout(timeout) },
    );
  } catch (error) {
    return failure(error, purpose);
  }

  const usage = response.usage
    ? {
        input: response.usage.input_tokens,
        cached: response.usage.input_tokens_details?.cached_tokens ?? 0,
        output: response.usage.output_tokens,
      }
    : null;
  const refused = response.output.some(
    (item) => item.type === "message" && item.content.some((part) => part.type === "refusal"),
  );
  if (refused) return { outcome: "refused", usage, retry: false };
  if (response.status !== "completed") return { outcome: "incomplete", usage, retry: false };

  // Never log the reply: it repeats what the client wrote.
  let json: unknown;
  try {
    json = JSON.parse(response.output_text);
  } catch {
    return { outcome: "invalid", usage, retry: true };
  }
  const parsed = schema.safeParse(json);
  return parsed.success
    ? { outcome: "ok", data: parsed.data, usage, retry: false }
    : { outcome: "invalid", usage, retry: true };
}

function failure(error: unknown, purpose: string): Attempt<never> {
  if (
    error instanceof OpenAI.APIConnectionTimeoutError ||
    error instanceof OpenAI.APIUserAbortError ||
    (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))
  ) {
    log.warn("ai.call", { purpose, outcome: "timeout" });
    return { outcome: "timeout", usage: null, retry: true };
  }
  if (error instanceof OpenAI.APIError && error.status) {
    // Messages can repeat the key or the input, so only the codes are logged.
    const { status, code, requestID } = error;
    log.error("ai.call", { purpose, outcome: "rejected", status, code, requestID });
    const temporary = status === 408 || status === 409 || status === 429 || status >= 500;
    return {
      outcome: "rejected",
      // OpenAI turned the request away, except that a server error may come after some work.
      usage: status < 500 ? NOTHING_USED : null,
      retry: temporary && code !== "insufficient_quota",
    };
  }
  log.error("ai.call", { purpose, outcome: "failed", name: (error as Error)?.name });
  return { outcome: "failed", usage: null, retry: true };
}
