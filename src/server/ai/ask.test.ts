import OpenAI from "openai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { askAi } from "./ask";
import { AI } from "./config";
import type { Ledger } from "./ledger";

vi.mock("server-only", () => ({}));

const SECRET_WORDS = "Our drivers call the office all day";
const request = {
  project: "p1",
  purpose: "test",
  promptVersion: 1,
  instructions: "List the facts.",
  input: SECRET_WORDS,
  schema: z.object({ facts: z.array(z.string()) }),
};

const reply = (content: object, extra: object = {}) =>
  Response.json({
    id: "resp_1",
    object: "response",
    status: "completed",
    output: [{ type: "message", role: "assistant", content: [content] }],
    usage: {
      input_tokens: 20,
      input_tokens_details: { cached_tokens: 5 },
      output_tokens: 7,
      total_tokens: 27,
    },
    ...extra,
  });
const text = (value: string) => ({ type: "output_text", text: value, annotations: [] });
const good = () => reply(text('{"facts":["Drivers call the office"]}'));
const refusedBy = (status: number, code = "code") =>
  Response.json({ error: { message: `Bad: ${SECRET_WORDS}`, code } }, { status });

/** The real OpenAI SDK, with fake replies in place of the network. */
function setup(...replies: (() => Response | Promise<Response>)[]) {
  const fetch = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>(async () =>
    replies.shift()!(),
  );
  const ledger = {
    reserve: vi.fn<Ledger["reserve"]>(async () => "call"),
    settle: vi.fn<Ledger["settle"]>(async () => {}),
    refuse: vi.fn<Ledger["refuse"]>(async () => {}),
  };
  const client = new OpenAI({ apiKey: "test", fetch: fetch as typeof globalThis.fetch });
  return { client, fetch, ledger, ask: () => askAi(request, { client, ledger }) };
}
const outcomes = (ledger: { settle: { mock: { calls: unknown[][] } } }) =>
  ledger.settle.mock.calls.map(([, ending]) => (ending as { outcome: string }).outcome);

let printed: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  printed = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  expect(JSON.stringify(printed.mock.calls)).not.toContain(SECRET_WORDS);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("askAi", () => {
  it("returns checked data and records what was used", async () => {
    const { ask, ledger, fetch } = setup(good);
    expect(await ask()).toEqual({
      ok: true,
      data: { facts: ["Drivers call the office"] },
      call: "call",
      attempts: 1,
    });
    expect(ledger.settle).toHaveBeenCalledExactlyOnceWith("call", {
      outcome: "ok",
      latencyMs: expect.any(Number),
      usage: { input: 20, cached: 5, output: 7 },
      error: undefined,
      costUsd: expect.closeTo((15 * 0.1 + 5 * 0.01 + 7 * 0.5) / 1_000_000, 12),
    });
    const body = JSON.parse(fetch.mock.calls[0]![1]!.body as string);
    expect(body).toMatchObject({ model: AI.models.luna, store: false, input: SECRET_WORDS });
    expect(body.max_output_tokens).toBe(AI.maxOutputTokens);
    expect(body.text.format).toMatchObject({ type: "json_schema", strict: true });
    expect(body.instructions).not.toContain(SECRET_WORDS);
  });

  it("uses Terra when a task asks for it", async () => {
    const { client, ledger, fetch } = setup(good);
    await askAi({ ...request, model: "terra" }, { client, ledger });
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string).model).toBe(AI.models.terra);
    expect(ledger.reserve.mock.calls[0]![0].model).toBe(AI.models.terra);
  });

  it("reserves the most the call could use before sending it", async () => {
    const { ask, ledger, fetch } = setup(good);
    ledger.reserve.mockImplementation(async ({ tokens }) => {
      expect(fetch).not.toHaveBeenCalled();
      expect(tokens).toBeGreaterThan(AI.maxOutputTokens + SECRET_WORDS.length);
      return "call";
    });
    expect((await ask()).ok).toBe(true);
  });

  it("sends nothing when the budget is spent", async () => {
    const { ask, ledger, fetch } = setup(good);
    ledger.reserve.mockResolvedValue(null);
    expect(await ask()).toMatchObject({ ok: false, reason: "budget" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends nothing when the budget cannot be checked", async () => {
    const { ask, ledger, fetch } = setup(good);
    ledger.reserve.mockRejectedValue(new Error("database down"));
    expect(await ask()).toMatchObject({ ok: false, reason: "failed" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("still answers when the result cannot be recorded", async () => {
    const { ask, ledger } = setup(good);
    ledger.settle.mockRejectedValue(new Error("database down"));
    expect((await ask()).ok).toBe(true);
  });

  it("refuses input that is too long", async () => {
    const { ledger } = setup();
    const long = { ...request, input: "a".repeat(AI.maxInputBytes) };
    const client = new OpenAI({ apiKey: "test" });
    expect(await askAi(long, { client, ledger })).toMatchObject({ ok: false, reason: "too_long" });
    expect(ledger.reserve).not.toHaveBeenCalled();
  });

  it("is off without a key", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const { ledger } = setup();
    expect(await askAi(request, { ledger })).toMatchObject({ ok: false, reason: "off" });
  });

  it.each([
    ["a busy server", () => refusedBy(500)],
    ["a rate limit", () => refusedBy(429, "rate_limit_exceeded")],
    ["broken JSON", () => reply(text('{"facts":'))],
    ["the wrong shape", () => reply(text('{"facts":"none"}'))],
    ["a lost connection", () => Promise.reject(new TypeError("fetch failed"))],
  ])("tries once more after %s", async (_, bad) => {
    const { ask, ledger, fetch } = setup(bad, good);
    expect((await ask()).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(ledger.reserve).toHaveBeenCalledTimes(2);
  });

  it("tries once more after a stalled reply, and counts both", async () => {
    const stalled = () => Promise.reject(new DOMException("Timed out", "TimeoutError"));
    const { ask, ledger } = setup(stalled, good);
    expect((await ask()).ok).toBe(true);
    expect(outcomes(ledger)).toEqual(["timeout", "ok"]);
    expect(ledger.settle.mock.calls[0]![1].usage).toBeNull();
  });

  it("stops after one retry", async () => {
    const { ask, ledger, fetch } = setup(
      () => refusedBy(503),
      () => refusedBy(503),
      good,
    );
    expect(await ask()).toMatchObject({ ok: false, reason: "rejected" });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(outcomes(ledger)).toEqual(["rejected", "rejected"]);
  });

  it.each([
    ["a wrong key", () => refusedBy(401), "rejected"],
    ["an empty account", () => refusedBy(429, "insufficient_quota"), "rejected"],
    ["a refusal", () => reply({ type: "refusal", refusal: "No" }), "refused"],
    ["a cut-off reply", () => reply(text('{"facts":'), { status: "incomplete" }), "incomplete"],
  ])("does not retry after %s", async (_, bad, reason) => {
    const { ask, fetch } = setup(bad, good);
    expect(await ask()).toMatchObject({ ok: false, reason });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives up at the deadline and keeps the reservation", async () => {
    const fetch = (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) => {
        init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
      });
    const { ledger } = setup();
    const client = new OpenAI({ apiKey: "test", fetch: fetch as typeof globalThis.fetch });
    // Pretend that almost all the time has gone.
    const real = performance.now.bind(performance);
    vi.spyOn(performance, "now")
      .mockImplementationOnce(() => real() - AI.deadlineMs + 100)
      .mockImplementation(real);
    expect(await askAi(request, { client, ledger })).toMatchObject({
      ok: false,
      reason: "timeout",
    });
    expect(ledger.settle).toHaveBeenCalledExactlyOnceWith(
      "call",
      expect.objectContaining({ outcome: "timeout", usage: null, costUsd: undefined }),
    );
  });
});
