import "server-only";

import { cache } from "react";
import { paymentEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * What an approved version costs, in cents. Admins set it. Null when we cannot read it:
 * then pages leave it out and nobody can pay, because an old price would be a wrong one.
 */
export const getUsdCents = cache(async (): Promise<number | null> => {
  try {
    const { data, error } = await createAdminClient()
      .from("prices")
      .select("usd_cents")
      .order("id", { ascending: false })
      .limit(1)
      .single();
    if (error) throw new Error(error.message);
    return data.usd_cents;
  } catch (error) {
    log.error("price.read", { error });
    return null;
  }
});

/** Rates outside this range are a mistake at the source, so nobody is charged by them. */
const SANE = { min: 500, max: 10_000 };

export type Price = {
  usdCents: number;
  /** Naira for one dollar. */
  rate: number;
  /** In kobo, rounded up to a whole ten naira. */
  amount: number;
};

export const priceAt = (rate: number, usdCents: number): Price => ({
  usdCents,
  rate,
  // Rounded first, so that a tiny error in the multiplication never adds ten naira.
  amount: Math.ceil(Math.round(usdCents * rate) / 1_000) * 1_000,
});

const HOUR = 60 * 60 * 1_000;
/** The source renews its rates once a day, and limits how often we may ask. */
const FRESH = 6 * HOUR;
/** How long the last good rate still counts while the source is down. */
const USABLE = 72 * HOUR;

async function fetchRate(source: string) {
  const response = await fetch(source, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
  const data = (await response.json()) as { result?: string; rates?: { NGN?: unknown } };
  const rate = data.rates?.NGN;
  if (
    response.ok &&
    data.result === "success" &&
    typeof rate === "number" &&
    rate >= SANE.min &&
    rate <= SANE.max
  )
    return rate;
  throw new Error(`No usable rate, status ${response.status}`);
}

/** Today's price in naira. Null when there is no price, or no rate to trust. */
export async function getPrice(): Promise<Price | null> {
  const [usdCents, rate] = await Promise.all([getUsdCents(), getRate()]);
  return usdCents === null || rate === null ? null : priceAt(rate, usdCents);
}

async function getRate(): Promise<number | null> {
  const source = paymentEnv().RATES_URL;
  const rates = createAdminClient().from("dollar_rates");
  const { data: last, error } = await rates
    .select("naira, fetched_at")
    .eq("source", source)
    .maybeSingle();
  if (error) log.error("price.last_rate", { error: error.message });
  const age = last ? Date.now() - Date.parse(last.fetched_at) : Infinity;
  if (last && age < FRESH) return last.naira;
  try {
    const naira = await fetchRate(source);
    const saved = await rates.upsert({ source, naira, fetched_at: new Date().toISOString() });
    if (saved.error) log.error("price.save_rate", { error: saved.error.message });
    return naira;
  } catch (error) {
    log.error("price.rate", { error });
    return last && age < USABLE ? last.naira : null;
  }
}
