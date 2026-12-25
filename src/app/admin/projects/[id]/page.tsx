import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StageBadge, typeName } from "@/features/admin/parts";
import { Answers, Records, Requirements } from "@/features/admin/project-views";
import { getAdminProject, openShared } from "@/features/admin/queries";
import { getInterview } from "@/features/discovery/interview/queries";
import { getDiscovery } from "@/features/discovery/queries";
import { exactTime } from "@/lib/date";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Project" };

// Emailing a document again makes its PDF first.
export const maxDuration = 60;

const views = {
  records: "Documents, payments and AI",
  requirements: "Requirements",
  answers: "Questions and answers",
};

export default async function AdminProjectPage({
  params,
  searchParams,
}: PageProps<"/admin/projects/[id]">) {
  const user = await requireAdmin();
  const project = await getAdminProject((await params).id);
  if (!project) notFound();
  const asked = (await searchParams).view;
  // Reading what the client wrote is on record, so it is never what opens first.
  const view = asked === "answers" || asked === "requirements" ? asked : "records";
  const shared = view === "records" ? null : await openShared(project.id, user);

  const facts = [
    { label: "Client", value: project.email },
    { label: "Building", value: shared && typeName(shared.type) },
    { label: "Company", value: shared?.company },
    {
      label: "Questions",
      value: project.max_questions > 0 && `${project.questions} of ${project.max_questions}`,
    },
    { label: "Started", value: exactTime(project.created_at) },
    { label: "Last activity", value: exactTime(project.updated_at) },
  ].filter(({ value }) => value);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 text-3xl break-words">{project.name ?? "Unnamed project"}</h1>
        <StageBadge stage={project.stage} />
      </div>
      {shared ? (
        <p className="mt-4 max-w-2xl leading-relaxed break-words whitespace-pre-wrap">
          <mark className="marker">{shared.idea}</mark>
        </p>
      ) : null}
      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
        {facts.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted text-sm">{label}</dt>
            <dd className="font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="bg-mist mt-6 max-w-2xl rounded-md px-5 py-4 leading-relaxed">
        {project.shared_until
          ? `The client lets you read this project until ${exactTime(project.shared_until)}. They can see when you do.`
          : "The client keeps their idea, answers and documents private. If they need help, ask them to open their project and press “Let the team see this project”."}
      </p>
      {project.shared_until ? (
        <nav aria-label="About this project" className="border-rule mt-8 border-b">
          <ul className="flex flex-wrap gap-x-6">
            {Object.entries(views).map(([key, label]) => (
              <li key={key}>
                <Link
                  href={`/admin/projects/${project.id}?view=${key}`}
                  // Loading a page early would count as reading it.
                  prefetch={false}
                  aria-current={view === key ? "page" : undefined}
                  className={cn(
                    "text-pine inline-flex min-h-11 items-center border-b-4 border-transparent font-semibold",
                    view === key && "border-pine",
                  )}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="mt-8">
        {view === "records" ? (
          <Records project={project.id} shared={project.shared_until !== null} />
        ) : shared ? (
          <Written project={project.id} view={view} />
        ) : null}
      </div>
    </>
  );
}

/** What the client wrote. Only after openShared() said yes. */
async function Written({ project, view }: { project: string; view: "answers" | "requirements" }) {
  const admin = createAdminClient();
  const interview = await getInterview(admin, project);
  if (view === "requirements") return <Requirements project={project} interview={interview} />;
  // Only the first projects have the old questions.
  const old = interview ? null : await getDiscovery(admin, project);
  return <Answers interview={interview} old={old} />;
}
