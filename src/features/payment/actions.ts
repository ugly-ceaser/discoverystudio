"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canMakePdf } from "@/features/discovery/interview/document-pdf";
import { getSavedDocument } from "@/features/discovery/interview/document-queries";
import { getProject } from "@/features/projects/queries";
import { paymentsOn } from "@/lib/env";
import { log } from "@/lib/log";
import { currentUser } from "@/server/auth";
import { getPrice } from "@/server/pay/price";
import { beginPayment, checkPayment, paymentsFor } from "./service";

export type PayResult =
  | { status: "ok"; url: string }
  | {
      status:
        | "paid"
        /** Paystack has no payment yet. */
        | "open"
        /** The bank is still working on it. */
        | "waiting"
        /** The newest payment did not go through. */
        | "declined"
        /** The price is not the one they saw. */
        | "changed"
        | "stale"
        | "limited"
        | "signed_out"
        | "failed";
    };

const paySchema = z.object({ version: z.int().positive(), amount: z.int().positive() });

/** Leads to Paystack, at exactly the price the client saw. */
export async function pay(id: string, input: unknown): Promise<PayResult> {
  try {
    const user = await currentUser();
    if (!user) return { status: "signed_out" };
    const parsed = paySchema.safeParse(input);
    if (!parsed.success || !paymentsOn()) return { status: "failed" };
    const { version, amount } = parsed.data;
    const project = await getProject(user.supabase, String(id));
    const saved = project && (await getSavedDocument(user.supabase, project.id, version));
    if (!saved) return { status: "stale" };
    // Nobody pays for a file we cannot make.
    if (!canMakePdf(saved.content)) return { status: "failed" };
    const price = await getPrice();
    if (!price) return { status: "failed" };
    if (price.amount !== amount) {
      revalidatePath("/projects", "layout");
      return { status: "changed" };
    }
    const result = await beginPayment(
      { project: project.id, user: user.id, email: user.email, version },
      price,
    );
    if (result.status === "paid") revalidatePath("/projects", "layout");
    return result;
  } catch (error) {
    log.error("payment.begin", { error });
    return { status: "failed" };
  }
}

/** What became of the payments for a version, once Paystack's window is closed. */
export async function checkAgain(id: string, input: unknown): Promise<PayResult> {
  try {
    const user = await currentUser();
    if (!user) return { status: "signed_out" };
    const version = z.int().positive().safeParse(input);
    const project = version.success ? await getProject(user.supabase, String(id)) : null;
    if (!project) return { status: "stale" };
    const found: Awaited<ReturnType<typeof checkPayment>>[] = [];
    for (const { reference } of (await paymentsFor(project.id, version.data!)).slice(0, 5)) {
      const state = await checkPayment(reference);
      if (state === "paid") {
        revalidatePath("/projects", "layout");
        return { status: "paid" };
      }
      found.push(state);
    }
    if (found.includes("waiting")) return { status: "waiting" };
    return { status: found[0] === "failed" ? "declined" : "open" };
  } catch (error) {
    log.error("payment.check", { error });
    return { status: "failed" };
  }
}
