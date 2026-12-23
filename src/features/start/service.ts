import "server-only";

import { publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/server/email/send";
import { startEmail } from "@/server/email/templates";
import { CONSENT_VERSION, type Start } from "./schema";

/** Saves the request and emails a private link. Creates the account, still unconfirmed, if needed. */
export async function requestStart(start: Start, ipHash: string): Promise<"sent" | "limited"> {
  const admin = createAdminClient();

  const saved = await admin.rpc("record_discovery_start", {
    p_email: start.email,
    p_idea: start.idea,
    p_ip_hash: ipHash,
    p_consent_version: CONSENT_VERSION,
  });
  if (saved.error) throw new Error(`Could not save the start: ${saved.error.message}`);
  if (!saved.data) {
    log.warn("start.limited");
    return "limited";
  }

  // generateLink only creates the one-time token. Supabase sends nothing.
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: start.email,
  });
  if (error) throw new Error(`Could not create the link: ${error.message}`);

  const link = new URL("/start/confirm", publicEnv().NEXT_PUBLIC_APP_URL);
  link.search = new URLSearchParams({
    start: saved.data,
    token: data.properties.hashed_token,
  }).toString();
  await sendEmail({ to: start.email, ...startEmail(link.href) });

  const { error: markError } = await admin
    .from("discovery_starts")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", saved.data);
  if (markError) log.error("start.mark_sent", { error: markError.message });
  return "sent";
}

/** Ties a start to the account that proved it owns the address. */
export async function confirmStart(startId: string, user: { id: string; email?: string }) {
  if (!user.email) return;
  const { error } = await createAdminClient()
    .from("discovery_starts")
    .update({ confirmed_at: new Date().toISOString(), user_id: user.id })
    .eq("id", startId)
    .eq("email", user.email)
    .is("confirmed_at", null);
  if (error) throw new Error(`Could not confirm the start: ${error.message}`);
}
