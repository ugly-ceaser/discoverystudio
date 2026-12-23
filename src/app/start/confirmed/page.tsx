import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MessagePage } from "@/components/errors/message-page";
import { ButtonLink } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Email confirmed", robots: { index: false } };

/** Stands in for project setup until Phase 2 replaces it. */
export default async function ConfirmedPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/start/confirm");

  const { data: start, error } = await supabase
    .from("discovery_starts")
    .select("idea")
    .order("confirmed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load the start: ${error.message}`);

  return (
    <MessagePage
      title="Your email is confirmed"
      message={
        <>
          {start ? (
            <span className="text-ink mb-4 block break-words whitespace-pre-wrap">
              <mark className="marker">{start.idea}</mark>
            </span>
          ) : null}
          Your idea is saved. The discovery questions aren’t ready yet, so there’s nothing else to
          do for now.
        </>
      }
      actions={
        <ButtonLink href="/" variant="secondary">
          Go to home page
        </ButtonLink>
      }
    />
  );
}
