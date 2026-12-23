import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** The signed-in person, or null. The session is verified, not just read. */
export async function currentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.email) return null;
  return { id: data.claims.sub, email: data.claims.email, supabase };
}

/** For pages and actions that need an account. */
export async function requireUser() {
  return (await currentUser()) ?? redirect("/sign-in");
}
