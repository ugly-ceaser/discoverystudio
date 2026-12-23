"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { checkForm, type FieldErrors } from "@/lib/form";
import { log } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";
import { visitorHash } from "@/server/visitor";
import { startSchema, type Start } from "./schema";
import { confirmStart, requestStart } from "./service";

export type StartResult =
  | { status: "sent"; email: string }
  | { status: "invalid"; errors: FieldErrors<Start> }
  | { status: "limited" | "failed" };

export async function startDiscovery(input: unknown): Promise<StartResult> {
  const { data, errors } = checkForm(startSchema, input);
  if (errors) return { status: "invalid", errors };
  try {
    const status = await requestStart(data, await visitorHash());
    return status === "sent" ? { status, email: data.email } : { status };
  } catch (error) {
    log.error("start.request", { error });
    return { status: "failed" };
  }
}

const linkSchema = z.object({ start: z.uuid(), token: z.string().min(1).max(200) });

/**
 * Uses the one-time link. This runs on a button press, not when the page opens,
 * because some mail scanners open every link and would use it up.
 */
export async function openStart(form: FormData) {
  const link = linkSchema.safeParse(Object.fromEntries(form));
  if (!link.success) redirect("/start/confirm");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: link.data.token,
    type: "email",
  });
  if (error || !data.user) {
    // Someone who opens their used link again, while still signed in, carries on.
    const { data: current } = await supabase.auth.getUser();
    redirect(current.user ? "/start/confirmed" : "/start/confirm");
  }
  await confirmStart(link.data.start, data.user);
  redirect("/start/confirmed");
}
