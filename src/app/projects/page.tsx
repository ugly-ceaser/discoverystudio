import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { listProjects } from "@/features/projects/queries";
import { STEP_COUNT } from "@/features/projects/schema";
import { requireUser } from "@/server/auth";

export default async function ProjectsPage() {
  const { supabase } = await requireUser();
  const projects = await listProjects(supabase);
  const newIdea = (
    <ButtonLink href="/#idea" variant="secondary">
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
          action={<ButtonLink href="/#idea">Start with your idea</ButtonLink>}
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
          const name = project.name ?? "Unnamed project";
          return (
            <li
              key={project.id}
              className="border-rule flex flex-wrap items-center justify-between gap-4 border-b py-5"
            >
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-lg break-words">{name}</h2>
                <p className="text-muted mt-1 line-clamp-2 break-words">{project.idea}</p>
                <div className="mt-2">
                  <Badge tone={ready ? "confirmed" : "neutral"}>
                    {ready ? "Setup finished" : `Setup: ${project.steps_done} of ${STEP_COUNT}`}
                  </Badge>
                </div>
              </div>
              <ButtonLink
                href={`/projects/${project.id}`}
                variant={ready ? "secondary" : "primary"}
                aria-label={`${ready ? "Open" : "Continue"} ${name}`}
              >
                {ready ? "Open" : "Continue"}
              </ButtonLink>
            </li>
          );
        })}
      </ul>
    </>
  );
}
