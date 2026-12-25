import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isFromPaystack, readTransaction } from "./paystack";
import { getPrice, priceAt } from "./price";

vi.mock("server-only", () => ({}));
const database = vi.hoisted(() => ({
  last: null as { naira: number; fetched_at: string } | null,
  cents: 800 as number | null,
  upsert: vi.fn(async () => ({ error: null })),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: database.last, error: null }) }),
        order: () => ({
          limit: () => ({
            single: async () =>
              database.cents === null
                ? { data: null, error: { message: "gone" } }
                : { data: { usd_cents: database.cents }, error: null },
          }),
        }),
      }),
      upsert: database.upsert,
    }),
  }),
}));

beforeEach(() => {
  database.last = null;
  database.cents = 800;
  database.upsert.mockClear();
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_x");
  vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", "whsec_x");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const reply = (body: unknown, status = 200) =>
  vi.stubGlobal("fetch", async () => Response.json(body, { status }));

describe("the price", () => {
  it("is the dollar price in naira, rounded up to ten", () => {
    expect(priceAt(1398.91711, 800)).toEqual({
      usdCents: 800,
      rate: 1398.91711,
      amount: 1_120_000,
    });
    // Nothing is added when it already is a round amount.
    expect(priceAt(1400, 800).amount).toBe(1_120_000);
    expect(priceAt(1400.01, 800).amount).toBe(1_121_000);
    expect(priceAt(1400, 950).amount).toBe(1_330_000);
  });

  it("is what an admin set, and missing when that cannot be read", async () => {
    reply({ result: "success", rates: { NGN: 1400 } });
    database.cents = 950;
    expect(await getPrice()).toEqual({ usdCents: 950, rate: 1400, amount: 1_330_000 });
    database.cents = null;
    expect(await getPrice()).toBeNull();
  });

  it("is missing rather than wrong when the rate cannot be trusted", async () => {
    for (const rates of [{ NGN: 1.4 }, { NGN: 1e9 }, { NGN: "1400" }, {}]) {
      reply({ result: "success", rates });
      expect(await getPrice()).toBeNull();
    }
    reply({ result: "error" }, 429);
    expect(await getPrice()).toBeNull();
    expect(database.upsert).not.toHaveBeenCalled();
    reply({ result: "success", rates: { NGN: 1400 } });
    expect((await getPrice())!.amount).toBe(1_120_000);
    expect(database.upsert).toHaveBeenCalledWith(expect.objectContaining({ naira: 1400 }));
  });

  it("asks for a rate only now and then, and outlives a source that is down", async () => {
    const fetched = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    reply({ result: "success", rates: { NGN: 1600 } });
    database.last = { naira: 1400, fetched_at: fetched(5) };
    expect((await getPrice())!.rate).toBe(1400);
    database.last = { naira: 1400, fetched_at: fetched(7) };
    expect((await getPrice())!.rate).toBe(1600);
    reply({ result: "error" }, 500);
    expect((await getPrice())!.rate).toBe(1400);
    database.last = { naira: 1400, fetched_at: fetched(73) };
    expect(await getPrice()).toBeNull();
  });
});

describe("messages from Paystack", () => {
  const body = '{"event":"charge.success"}';
  const sign = (words: string, secret: string) =>
    createHmac("sha512", secret).update(words).digest("hex");
  const check = (header: Record<string, string>, text = body) =>
    isFromPaystack(text, new Headers(header));
  const good = sign(`17.${body}`, "whsec_x");

  it("count only with the right signature", () => {
    expect(check({ "paystack-signature": `t=17,v1=key1:${good}` })).toBe(true);
    // While a key is being replaced, there is one signature for each.
    expect(check({ "paystack-signature": `t=17,v1=old:${"0".repeat(128)},v1=new:${good}` })).toBe(
      true,
    );
    for (const header of [
      `t=18,v1=key1:${good}`,
      `t=17,v1=key1:${sign(`17.${body}`, "whsec_other")}`,
      `v1=key1:${good}`,
      "t=17,v1=key1:",
      "t=17",
      "nonsense",
    ])
      expect(check({ "paystack-signature": header })).toBe(false);
    expect(check({ "paystack-signature": `t=17,v1=key1:${good}` }, `${body} `)).toBe(false);
    expect(check({})).toBe(false);
  });

  it("may have the older signature, but never instead of a wrong new one", () => {
    const older = sign(body, "sk_test_x");
    expect(check({ "x-paystack-signature": older })).toBe(true);
    expect(check({ "x-paystack-signature": sign(body, "whsec_x") })).toBe(false);
    expect(check({ "x-paystack-signature": older, "paystack-signature": "t=17,v1=a:b" })).toBe(
      false,
    );
  });
});

describe("readTransaction", () => {
  it("knows an unknown payment from a failure to ask", async () => {
    reply({ status: false, code: "transaction_not_found" }, 400);
    expect(await readTransaction("x")).toBeNull();
    reply({ status: false, code: "invalid_key" }, 401);
    await expect(readTransaction("x")).rejects.toThrow("401 invalid_key");
  });
});
