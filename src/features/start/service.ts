import "server-only";

import { adminEmails, publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/server/email/send";
import { signInEmail, startEmail, type Email } from "@/server/email/templates";
import { CONSENT_VERSION, type Start } from "./schema";

type User = { id: string; email?: string };

/** Emails a one-time link. Creates the account, still unconfirmed, if needed. */
async function sendLink(email: string, template: (link: string) => Email, startId?: string) {
  // generateLink only creates the one-time token. Supabase sends nothing.
  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error) throw new Error(`Could not create the link: ${error.message}`);

  const link = new URL("/start/confirm", publicEnv().NEXT_PUBLIC_APP_URL);
  if (startId) link.searchParams.set("start", startId);
  link.searchParams.set("token", data.properties.hashed_token);
  await sendEmail({ to: email, ...template(link.href) });
}

/** Saves an idea and the consent that came with it. Null when a limit is reached. */
async function saveStart({ email, idea }: Pick<Start, "email" | "idea">, ipHash: string) {
  const { data, error } = await createAdminClient().rpc("record_discovery_start", {
    p_email: email,
    p_idea: idea,
    p_ip_hash: ipHash,
    p_consent_version: CONSENT_VERSION,
  });
  if (error) throw new Error(`Could not save the start: ${error.message}`);
  if (!data) log.warn("start.limited");
  return data as string | null;
}

/** Saves the request and emails a private link. */
export async function requestStart(start: Start, ipHash: string): Promise<"sent" | "limited"> {
  const id = await saveStart(start, ipHash);
  if (!id) return "limited";
  await sendLink(start.email, startEmail, id);

  const { error } = await createAdminClient()
    .from("discovery_starts")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", id);
  if (error) log.error("start.mark_sent", { error: error.message });
  return "sent";
}

async function allowSignInEmail(email: string, ipHash: string) {
  const { data, error } = await createAdminClient().rpc("allow_sign_in_email", {
    p_email: email,
    p_ip_hash: ipHash,
  });
  if (error) throw new Error(`Could not check the limit: ${error.message}`);
  if (!data) log.warn("sign_in.limited");
  return data;
}

/**
 * Emails a sign-in link to someone who has an idea with us. Unknown addresses
 * get nothing, and the caller must not reveal which case it was.
 */
export async function requestSignIn(email: string, ipHash: string): Promise<"sent" | "limited"> {
  if (!(await allowSignInEmail(email, ipHash))) return "limited";
  const { data: start, error } = await createAdminClient()
    .from("discovery_starts")
    .select("id, confirmed_at")
    .eq("email", email)
    .order("confirmed_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the address: ${error.message}`);
  // Someone who never opened their first link gets their idea opened by this one.
  if (start) await sendLink(email, signInEmail, start.confirmed_at ? undefined : start.id);
  // Admins do not need an idea of their own.
  else if (adminEmails().includes(email)) await sendLink(email, signInEmail);
  return "sent";
}

/** Replaces a used or expired link, sent only to the address that asked for it. */
export async function resendLink(startId: string, ipHash: string): Promise<"sent" | "limited"> {
  const { data: start, error } = await createAdminClient()
    .from("discovery_starts")
    .select("email")
    .eq("id", startId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the start: ${error.message}`);
  if (!start) return "sent";
  if (!(await allowSignInEmail(start.email, ipHash))) return "limited";
  await sendLink(start.email, signInEmail, startId);
  return "sent";
}

/** Turns the idea behind a link into a project. Null when it belongs to someone else. */
export async function openProject(startId: string, user: User) {
  if (!user.email) return null;
  const { data, error } = await createAdminClient().rpc("open_start", {
    p_start: startId,
    p_user: user.id,
    p_email: user.email,
  });
  if (error) throw new Error(`Could not open the start: ${error.message}`);
  return data as string | null;
}

/** A project for another idea of someone who is signed in, so no link is needed. */
export async function addProject(idea: string, user: User, ipHash: string) {
  // Lower case, as every address is saved.
  const email = user.email?.toLowerCase();
  if (!email) throw new Error("The account has no address");
  const start = await saveStart({ email, idea }, ipHash);
  if (!start) return null;
  const project = await openProject(start, { ...user, email });
  if (!project) throw new Error("Could not open the new idea");
  return project;
}
