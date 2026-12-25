import "server-only";

import { randomUUID } from "node:crypto";
import { makePdf, pdfName } from "@/features/discovery/interview/document-pdf";
import type { DocumentContent } from "@/features/discovery/interview/document";
import { liveMode, publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/server/email/send";
import { documentEmail } from "@/server/email/templates";
import { openCheckout, readTransaction } from "@/server/pay/paystack";
import type { Price } from "@/server/pay/price";

/** Everything here reads past row level security, so check first who is asking. */

type Result<T> = { data: T; error: { message: string } | null };
function ok<T>({ data, error }: Result<T>, what: string) {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
  return data;
}

const documentUrl = (project: string, version: number, path = "") =>
  new URL(
    `/projects/${project}/document${path}?version=${version}`,
    publicEnv().NEXT_PUBLIC_APP_URL,
  ).href;

/** The payments for one version in the mode we run in, newest first. */
export async function paymentsFor(project: string, version: number) {
  return ok(
    await createAdminClient()
      .from("payments")
      .select("reference, status, amount, checkout_url, created_at, emailed_at")
      .eq("project_id", project)
      .eq("version", version)
      .eq("live", liveMode())
      .order("created_at", { ascending: false })
      .limit(20),
    "load the payments",
  )!;
}

/** Whether this version may be downloaded. */
export const isPaid = async (project: string, version: number) =>
  (await paymentsFor(project, version)).some(({ status }) => status === "paid");

/**
 * Asks Paystack about a payment and records the answer. Nobody's word counts but
 * Paystack's: not the browser that returns, and not the message that announces it.
 */
export async function checkPayment(
  reference: string,
): Promise<"paid" | "open" | "waiting" | "failed"> {
  const admin = createAdminClient();
  const found = await readTransaction(reference);
  if (!found || found.reference !== reference) return "open";
  if (found.status === "success") {
    const settled = ok(
      await admin.rpc("settle_payment", {
        p_reference: reference,
        p_amount: found.amount,
        p_currency: found.currency,
        p_live: found.domain === "live",
        p_provider_id: String(found.id),
        p_paid_at: found.paid_at ?? new Date().toISOString(),
      }),
      "save the payment",
    );
    if (settled === "ok") return "paid";
    // Somebody paid something else than we asked for. A person has to look at it.
    log.error("payment.not_settled", { reference, settled });
    return "open";
  }
  if (found.status === "failed" || found.status === "reversed") {
    ok(await admin.rpc("fail_payment", { p_reference: reference }), "save the payment");
    return "failed";
  }
  // Nobody has paid yet when it is "abandoned", or "ongoing": a code or a transfer that
  // Paystack still expects from the client, who may have closed the window instead.
  return ["pending", "processing", "queued"].includes(found.status) ? "waiting" : "open";
}

/** How long the same payment page is offered again, with the same price. */
const REUSE_MS = 60 * 60 * 1_000;

/** Returns the address to pay at. "paid" when that has already happened. */
export async function beginPayment(
  {
    project,
    user,
    email,
    version,
  }: Record<"project" | "user" | "email", string> & {
    version: number;
  },
  price: Price,
): Promise<{ status: "paid" | "waiting" | "stale" | "limited" } | { status: "ok"; url: string }> {
  const earlier = (await paymentsFor(project, version)).filter(({ status }) => status !== "failed");
  // Someone who paid and came straight back must not pay again.
  for (const { reference, status, checkout_url, amount, created_at } of earlier.slice(0, 5)) {
    const state = status === "paid" ? "paid" : await checkPayment(reference);
    // Nor while a bank is still moving their money.
    if (state === "paid" || state === "waiting") return { status: state };
    const fresh = Date.now() - Date.parse(created_at) < REUSE_MS;
    if (checkout_url && fresh && amount === price.amount) {
      const [again] = (await paymentsFor(project, version)).filter(
        (p) => p.reference === reference,
      );
      if (again?.status === "started") return { status: "ok", url: checkout_url };
    }
  }

  const admin = createAdminClient();
  const reference = `ds-${randomUUID().replaceAll("-", "")}`;
  const started = ok(
    await admin.rpc("start_payment", {
      p_project: project,
      p_user: user,
      p_version: version,
      p_reference: reference,
      p_usd_cents: price.usdCents,
      p_rate: price.rate,
      p_amount: price.amount,
      p_live: liveMode(),
    }),
    "start the payment",
  );
  if (started !== "ok") return { status: started as "paid" | "stale" | "limited" };
  const url = await openCheckout({
    email,
    reference,
    amount: price.amount,
    paidUrl: documentUrl(project, version, "/paid"),
    cancelUrl: documentUrl(project, version),
  });
  ok(await admin.rpc("save_checkout", { p_reference: reference, p_url: url }), "save the page");
  return { status: "ok", url };
}

/**
 * Emails the PDF of a paid document, once. False when it has to be tried again.
 * The PDF stays in the client's account whatever happens here.
 */
export async function deliver(reference: string): Promise<boolean> {
  const admin = createAdminClient();
  if (!ok(await admin.rpc("claim_delivery", { p_reference: reference }), "claim the email"))
    return true;
  let sent = false;
  try {
    const payment = ok(
      await admin
        .from("payments")
        .select("project_id, user_id, documents(version, approved_at, content)")
        .eq("reference", reference)
        .single(),
      "load the payment",
    );
    const { project_id, user_id, documents: saved } = payment!;
    if (!project_id || !user_id || !saved) throw new Error("The document is gone.");
    const { data, error } = await admin.auth.admin.getUserById(user_id);
    if (error || !data.user.email) throw new Error("The account has no email address.");
    const file = {
      content: saved.content as unknown as DocumentContent,
      version: saved.version,
      approvedAt: saved.approved_at,
    };
    await sendEmail({
      to: data.user.email,
      ...documentEmail(
        documentUrl(project_id, saved.version),
        // An older version keeps the name it had when it was approved.
        file.content.blueprint ? "Product Blueprint" : "product requirements document",
      ),
      attachments: [
        {
          filename: pdfName(file),
          content: await makePdf(file),
          contentType: "application/pdf",
        },
      ],
    });
    sent = true;
  } catch (error) {
    log.error("payment.deliver", { error, reference });
  }
  ok(
    await admin.rpc("finish_delivery", { p_reference: reference, p_sent: sent }),
    "save the email",
  );
  return sent;
}
