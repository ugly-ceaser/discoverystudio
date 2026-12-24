import "server-only";

import { paymentEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

/** For each approved version of a PRD. */
export const PRICE_USD = 8;

/** Rates outside this range are a mistake at the source, so nobody is charged by them. */
const SANE = { min: 500, max: 10_000 };

export type Price = {
  usdCents: number;
  /** Naira for one dollar. */
  rate: number;
  /** In kobo, rounded up to a whole ten naira. */
  amount: number;
};

export const priceAt = (rate: number): Price => ({
  usdCents: PRICE_USD * 100,
  rate,
  // Rounded first, so that a tiny error in the multiplication never adds ten naira.
  amount: Math.ceil(Math.round(PRICE_USD * rate * 100) / 1_000) * 1_000,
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

/** Today's price in naira. Null when there is no rate to trust. */
export async function getPrice(): Promise<Price | null> {
  const source = paymentEnv().RATES_URL;
  const rates = createAdminClient().from("dollar_rates");
  const { data: last, error } = await rates
    .select("naira, fetched_at")
    .eq("source", source)
    .maybeSingle();
  if (error) log.error("price.last_rate", { error: error.message });
  const age = last ? Date.now() - Date.parse(last.fetched_at) : Infinity;
  if (last && age < FRESH) return priceAt(last.naira);
  try {
    const naira = await fetchRate(source);
    const saved = await rates.upsert({ source, naira, fetched_at: new Date().toISOString() });
    if (saved.error) log.error("price.save_rate", { error: saved.error.message });
    return priceAt(naira);
  } catch (error) {
    log.error("price.rate", { error });
    return last && age < USABLE ? priceAt(last.naira) : null;
  }
}
