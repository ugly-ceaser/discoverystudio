import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClasses, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DeleteProject } from "@/features/projects/delete-project";
import { listProjects, projectPath } from "@/features/projects/queries";
import { STEP_COUNT } from "@/features/projects/schema";
import { longDate } from "@/lib/date";
import { requireUser } from "@/server/auth";

const stages: Record<string, string> = {
  new: "Ready for discovery",
  in_progress: "In discovery",
  thinking: "In discovery",
  paused: "Paused",
  review: "Answers in",
  approved: "Approved by you",
};

export default async function ProjectsPage() {
  const { supabase } = await requireUser();
  const projects = await listProjects(supabase);
  const newIdea = (
    <ButtonLink href="/projects/new" variant="secondary">
      Start another idea
    </ButtonLink>
  );

  if (projects.length === 0) {
    return (
      <>
        <PageHeader title="Your projects" />
        <EmptyState
          title="No projects yet"
          description="Tell us what you want to build and we’ll set up your first project."
          action={<ButtonLink href="/projects/new">Start with your idea</ButtonLink>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Your projects" actions={newIdea} />
      <ul className="border-rule border-t">
        {projects.map((project) => {
          const ready = project.steps_done >= STEP_COUNT;
          const finished = ["review", "approved"].includes(project.discovery ?? "");
          const { paid } = project;
          const name = project.name ?? "Unnamed project";
          return (
            <li
              key={project.id}
              className="border-rule flex flex-wrap items-center justify-between gap-4 border-b py-5"
            >
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-lg break-words">{name}</h2>
                <p className="text-muted mt-1 line-clamp-2 break-words">{project.idea}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Badge tone={project.discovery === "approved" ? "confirmed" : "neutral"}>
                    {ready
                      ? stages[project.discovery ?? "new"]
                      : `Setup: ${project.steps_done} of ${STEP_COUNT}`}
                  </Badge>
                  {paid ? (
                    <>
                      <Badge tone="confirmed">Paid</Badge>
                      <span className="text-muted text-sm">
                        Version {paid.version}, {longDate(paid.paid_at!)}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                {paid ? (
                  // A plain link, because this is a file and not a page.
                  <a
                    href={`/projects/${project.id}/document/pdf?version=${paid.version}`}
                    className={buttonClasses(finished ? "primary" : "secondary")}
                    aria-label={`Download PDF again: ${name}`}
                  >
                    Download PDF again
                  </a>
                ) : null}
                <ButtonLink
                  href={projectPath(project)}
                  variant={finished ? "secondary" : "primary"}
                  aria-label={`${finished ? "Open" : "Continue"} ${name}`}
                >
                  {finished ? "Open" : "Continue"}
                </ButtonLink>
                <DeleteProject id={project.id} name={name} paid={Boolean(paid)} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-muted mt-6 max-w-2xl text-sm leading-relaxed">
        We delete a project one month after you last open it, and email you two weeks before.{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          How we keep your information
        </Link>
      </p>
    </>
  );
}
