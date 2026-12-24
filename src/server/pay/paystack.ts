import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { paymentEnv } from "@/lib/env";

/** The only place that talks to Paystack. */

async function call(path: string, body?: object) {
  const env = paymentEnv();
  const response = await fetch(new URL(path, env.PAYSTACK_BASE_URL), {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const reply = (await response.json().catch(() => null)) as { code?: string } | null;
  if (response.ok) return reply;
  if (reply?.code === "transaction_not_found") return null;
  throw new Error(`Paystack answered ${response.status} ${reply?.code ?? ""}`.trim());
}

const opened = z.object({ data: z.object({ authorization_url: z.url() }) });

/** Opens a payment and returns the address of Paystack's own page for it. */
export async function openCheckout(input: {
  email: string;
  reference: string;
  /** In kobo. */
  amount: number;
  /** Where the client returns to after paying, and after changing their mind. */
  paidUrl: string;
  cancelUrl: string;
}) {
  const reply = await call("/transaction/initialize", {
    email: input.email,
    reference: input.reference,
    amount: input.amount,
    currency: "NGN",
    callback_url: input.paidUrl,
    metadata: { cancel_action: input.cancelUrl },
  });
  return opened.parse(reply).data.authorization_url;
}

const transaction = z.object({
  data: z.object({
    id: z.number(),
    status: z.string(),
    reference: z.string(),
    amount: z.number(),
    currency: z.string(),
    domain: z.string(),
    paid_at: z.string().nullable(),
  }),
});

/** What Paystack knows about a payment. Null when it never heard of it. */
export async function readTransaction(reference: string) {
  const reply = await call(`/transaction/verify/${encodeURIComponent(reference)}`);
  return reply && transaction.parse(reply).data;
}

const same = (given: string, expected: string) => {
  const [a, b] = [Buffer.from(given), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
};

const sign = (words: string, secret: string) =>
  createHmac("sha512", secret).update(words).digest("hex");

/**
 * Whether Paystack sent this message. Its "Paystack-Signature" header looks like
 * "t=<time>,v1=<key>:<signature>", with one v1 for each key in use. Accounts from before
 * that get "x-paystack-signature", made with the secret key. We do not reject old
 * messages: they only make us ask Paystack again, so a repeated one changes nothing.
 */
export function isFromPaystack(body: string, headers: Headers) {
  const { PAYSTACK_WEBHOOK_SECRET, PAYSTACK_SECRET_KEY } = paymentEnv();
  const header = headers.get("paystack-signature");
  if (!header) {
    const older = headers.get("x-paystack-signature");
    return older !== null && same(older, sign(body, PAYSTACK_SECRET_KEY));
  }
  const parts = header.split(",").map((part) => part.trim());
  const time = parts.find((part) => part.startsWith("t="))?.slice(2);
  if (!time) return false;
  const expected = sign(`${time}.${body}`, PAYSTACK_WEBHOOK_SECRET);
  return parts
    .filter((part) => part.startsWith("v1="))
    .some((part) => same(part.split(":").at(-1)!, expected));
}
