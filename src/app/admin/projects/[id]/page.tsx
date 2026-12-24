import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StageBadge, typeName } from "@/features/admin/parts";
import { Answers, Records, Requirements } from "@/features/admin/project-views";
import { getAdminProject } from "@/features/admin/queries";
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
  requirements: "Requirements",
  answers: "Questions and answers",
  records: "Documents, payments and AI",
};

export default async function AdminProjectPage({
  params,
  searchParams,
}: PageProps<"/admin/projects/[id]">) {
  await requireAdmin();
  const project = await getAdminProject((await params).id);
  if (!project) notFound();
  const asked = (await searchParams).view;
  const view = asked === "answers" || asked === "records" ? asked : "requirements";
  const admin = createAdminClient();
  const interview = await getInterview(admin, project.id);
  // Only the first projects have the old questions.
  const old = interview ? null : await getDiscovery(admin, project.id);

  const facts = [
    { label: "Client", value: project.email },
    { label: "Building", value: typeName(project.type) },
    { label: "Company", value: project.company },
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
      <p className="mt-4 max-w-2xl leading-relaxed break-words whitespace-pre-wrap">
        <mark className="marker">{project.idea}</mark>
      </p>
      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
        {facts.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted text-sm">{label}</dt>
            <dd className="font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <nav aria-label="About this project" className="border-rule mt-8 mb-8 border-b">
        <ul className="flex flex-wrap gap-x-6">
          {Object.entries(views).map(([key, label]) => (
            <li key={key}>
              <Link
                href={`/admin/projects/${project.id}?view=${key}`}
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
      {view === "answers" ? (
        <Answers interview={interview} old={old} />
      ) : view === "records" ? (
        <Records project={project.id} interview={interview} />
      ) : (
        <Requirements project={project.id} interview={interview} />
      )}
    </>
  );
}
