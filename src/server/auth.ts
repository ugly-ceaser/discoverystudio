import "server-only";

import { notFound, redirect } from "next/navigation";
import { adminEmails } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/** The signed-in person, or null. The session is verified, not just read. */
export async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.email) return null;
  const { sub: id, email, amr } = data.claims;
  // Whoever opened our emailed link can read that inbox. A password proves nothing about it.
  const byLink = (amr ?? []).some((one) => typeof one === "object" && one.method === "otp");
  return { id, email, admin: byLink && adminEmails().includes(email.toLowerCase()), supabase };
}

/** For pages and actions that need an account. */
export async function requireUser() {
  return (await currentUser()) ?? redirect("/sign-in");
}

/**
 * For every admin page. A layout is not enough, because Next.js can load a page without
 * running it again. Others get the same answer as for a page that is not there.
 */
export async function requireAdmin() {
  const user = await requireUser();
  return user.admin ? user : notFound();
}
