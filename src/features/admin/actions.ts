"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { extraLimits, nextTarget, reopened } from "@/features/discovery/interview/engine";
import { getInterview } from "@/features/discovery/interview/queries";
import { deliver } from "@/features/payment/service";
import { log } from "@/lib/log";
import { dollars, PRICE_RANGE } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/server/auth";

export type AdminResult = { ok: boolean; message: string } | null;

const no = (message: string): AdminResult => ({ ok: false, message });
const NOT_ALLOWED = "Sign in again to do this.";
const FAILED = "That didn’t work. Try again in a moment.";
const CHANGED = "The project has changed since you opened this page. Reload it first.";

const reopenSchema = z.object({
  project: z.uuid(),
  version: z.coerce.number().int().positive(),
  reason: z.string().trim().min(1, "Write a reason.").max(500, "Use 500 characters or fewer."),
});

/** Gives the client five more questions. Only they can answer them, and approve again. */
export async function reopenDiscovery(_: AdminResult, form: FormData): Promise<AdminResult> {
  try {
    const user = await currentUser();
    if (!user?.admin) return no(NOT_ALLOWED);
    const input = reopenSchema.safeParse(Object.fromEntries(form));
    if (!input.success)
      return no(input.error.issues.find(({ path }) => path[0] === "reason")?.message ?? FAILED);
    const { project, version, reason } = input.data;
    const admin = createAdminClient();
    const interview = await getInterview(admin, project);
    if (!interview || interview.version !== version) return no(CHANGED);
    const limits = extraLimits(interview.rules.limits);
    if (!nextTarget(reopened({ ...interview.rules, limits })))
      return no("There is nothing left to ask. The client can still change any answer themselves.");
    const { data, error } = await admin.rpc("admin_reopen", {
      p_project: project,
      p_admin: user.id,
      p_email: user.email,
      p_version: version,
      p_limits: limits,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
    if (data === "limited")
      return no("This project already had all the extra questions it can get.");
    if (data !== "ok") return no(CHANGED);
    revalidatePath("/", "layout");
    return { ok: true, message: "Reopened. The client can now answer up to 5 more questions." };
  } catch (error) {
    log.error("admin.reopen", { error });
    return no(FAILED);
  }
}

/** Emails a paid document again, to the client and nobody else. */
export async function resendDocument(_: AdminResult, form: FormData): Promise<AdminResult> {
  try {
    const user = await currentUser();
    if (!user?.admin) return no(NOT_ALLOWED);
    const reference = z.string().max(100).safeParse(form.get("reference"));
    if (!reference.success) return no(FAILED);
    const { data, error } = await createAdminClient().rpc("admin_resend", {
      p_reference: reference.data,
      p_admin: user.id,
      p_email: user.email,
    });
    if (error) throw new Error(error.message);
    if (data === "limited") return no("It was sent a moment ago. Wait 2 minutes first.");
    if (data !== "ok") return no(CHANGED);
    const sent = await deliver(reference.data);
    revalidatePath("/admin", "layout");
    return sent
      ? { ok: true, message: "Sent to the client." }
      : no("The email could not be sent. The client can still download the PDF.");
  } catch (error) {
    log.error("admin.resend", { error });
    return no(FAILED);
  }
}

const priceSchema = z.object({
  from: z.int(),
  to: z.int().min(PRICE_RANGE.min).max(PRICE_RANGE.max),
  reason: z.string().trim().min(1).max(500),
});

/** Sets what a document costs, for everybody who pays from now on. */
export async function setPrice(input: unknown): Promise<AdminResult> {
  try {
    const user = await currentUser();
    if (!user?.admin) return no(NOT_ALLOWED);
    const parsed = priceSchema.safeParse(input);
    if (!parsed.success) return no(FAILED);
    const { from, to, reason } = parsed.data;
    const { data, error } = await createAdminClient().rpc("admin_set_price", {
      p_admin: user.id,
      p_email: user.email,
      p_from: from,
      p_to: to,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    if (data !== "ok") return no("Somebody else changed the price just now. Check it first.");
    return { ok: true, message: `Done. Clients now pay ${dollars(to)}.` };
  } catch (error) {
    log.error("admin.price", { error });
    return no(FAILED);
  }
}
