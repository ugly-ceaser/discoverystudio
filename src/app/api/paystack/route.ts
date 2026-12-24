import { z } from "zod";
import { checkPayment, deliver } from "@/features/payment/service";
import { paymentsOn } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { isFromPaystack } from "@/server/pay/paystack";

// Making the PDF and sending it happens before we answer.
export const maxDuration = 60;

const message = z.object({
  event: z.string(),
  data: z.object({ reference: z.string().max(100).nullish() }).loose(),
});

/**
 * Paystack tells us about a payment here. It repeats the message until we answer 200,
 * which also repeats an email that failed. It works even if the client closed the page.
 */
export async function POST(request: Request) {
  if (!paymentsOn()) return new Response(null, { status: 404 });
  const body = await request.text();
  if (!isFromPaystack(body, request.headers)) {
    log.warn("payment.bad_signature");
    return new Response(null, { status: 401 });
  }
  try {
    const { event, data } = message.parse(JSON.parse(body));
    if (event !== "charge.success") {
      // Refunds and disputes are for a person to handle.
      if (/^(refund|charge\.dispute)/.test(event)) log.error("payment.attention", { event });
      return new Response(null, { status: 200 });
    }
    const { data: ours, error } = await createAdminClient()
      .from("payments")
      .select("reference")
      .eq("reference", data.reference ?? "")
      .maybeSingle();
    if (error) throw new Error(error.message);
    // The same Paystack account may be used for other things.
    if (!ours) return new Response(null, { status: 200 });
    if ((await checkPayment(ours.reference)) === "paid" && !(await deliver(ours.reference)))
      return new Response(null, { status: 503 });
    return new Response(null, { status: 200 });
  } catch (error) {
    log.error("payment.message", { error });
    return new Response(null, { status: 500 });
  }
}
