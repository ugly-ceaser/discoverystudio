import Link from "next/link";
import { exactTime, longDate } from "@/lib/date";
import { createAdminClient } from "@/lib/supabase/admin";
import { TeamAccessButton } from "./team-access-button";

const link = "text-pine font-semibold underline underline-offset-4";

/** The client decides whether our team may read this project, and sees when it did. */
export async function TeamAccess({ project, until }: { project: string; until: string | null }) {
  // Only the server may read the log. This project belongs to whoever is asking.
  const { data, error } = await createAdminClient()
    .from("admin_actions")
    .select("id, created_at")
    .eq("project_id", project)
    .eq("action", "open_project")
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`Could not load who opened the project: ${error.message}`);
  const open = until !== null && new Date(until) > new Date();
  return (
    <section aria-labelledby="team-access" className="border-rule mt-6 border-t pt-6">
      <h2 id="team-access" className="text-base tracking-normal">
        {open ? "Our team can read this project" : "Private to you"}
      </h2>
      <p className="mt-1 text-sm leading-relaxed">
        {open ? (
          <>
            You allowed it until {longDate(until)}. Need help with something?{" "}
            <Link href="/contact" className={link}>
              Tell us what
            </Link>
          </>
        ) : (
          <>
            Our team can’t open your idea, answers or document in our dashboard. If you need help,
            you can let them for 7 days.{" "}
            <Link href="/privacy" className={link}>
              How we keep it private
            </Link>
          </>
        )}
      </p>
      <TeamAccessButton project={project} open={open} />
      {data.length > 0 ? (
        <>
          <h3 className="mt-4 text-sm tracking-normal">When our team opened it</h3>
          <ul className="text-muted mt-1 text-sm leading-relaxed">
            {data.map(({ id, created_at }) => (
              <li key={id}>{exactTime(created_at)}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
