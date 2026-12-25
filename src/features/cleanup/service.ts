import "server-only";

import { adminEmails, publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/server/email/send";
import { deletionEmail } from "@/server/email/templates";

/** How many emails or accounts one run handles. The rest wait until tomorrow. */
const AT_ONCE = 40;
/** How long we keep the steps of AI work. What the calls cost stays with the project. */
const TRACES_MS = 180 * 24 * 60 * 60 * 1_000;
const WARNING_MS = 14 * 24 * 60 * 60 * 1_000;

/**
 * The daily clean-up that /privacy promises. The database decides what goes, and never
 * deletes a project unless its owner was warned two weeks before.
 */
export async function cleanUp() {
  const admin = createAdminClient();
  const deleted = await admin.rpc("delete_unused");
  if (deleted.error) throw new Error(`Could not delete: ${deleted.error.message}`);

  const old = await admin
    .from("ai_traces")
    .delete()
    .lt("started_at", new Date(Date.now() - TRACES_MS).toISOString());
  if (old.error) log.error("cleanup.traces", { error: old.error.message });

  const due = await admin.rpc("notices_due", { p_limit: AT_ONCE });
  if (due.error) throw new Error(`Could not find who to warn: ${due.error.message}`);
  let warned = 0;
  for (const { id, name, email } of due.data) {
    try {
      const sent = new Date();
      const link = new URL(`/projects/${id}`, publicEnv().NEXT_PUBLIC_APP_URL).href;
      const on = new Date(sent.getTime() + WARNING_MS).toISOString();
      await sendEmail({ to: email, ...deletionEmail({ link, name, on }) });
      const { error } = await admin
        .from("deletion_notices")
        .upsert({ project_id: id, sent_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
      warned++;
    } catch (error) {
      // Without a saved warning nothing is deleted, and tomorrow we try again.
      log.error("cleanup.warn", { error, project: id });
    }
  }

  const empty = await admin.rpc("empty_accounts", { p_limit: AT_ONCE });
  if (empty.error) throw new Error(`Could not find empty accounts: ${empty.error.message}`);
  let accounts = 0;
  for (const { id, email } of empty.data) {
    // Admins do not need an idea of their own.
    if (adminEmails().includes(email)) continue;
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) log.error("cleanup.account", { error: error.message });
    else accounts++;
  }

  const result = {
    ...(deleted.data as Record<"projects" | "starts" | "enquiries", number>),
    accounts,
    warned,
    failed: due.data.length - warned,
  };
  log.info("cleanup.done", result);
  return result;
}
