import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Answers } from "@/features/discovery/answers";
import { InterviewAnswers } from "@/features/discovery/interview/answers";
import { LeftOut } from "@/features/discovery/interview/left-out";
import { getInterview } from "@/features/discovery/interview/queries";
import { getDiscovery } from "@/features/discovery/queries";
import { getProject } from "@/features/projects/queries";
import { chooseStep, PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Your answers and details" };

/** Everything the client gave us, to look something up or change it. */
export default async function AnswersPage({ params }: PageProps<"/projects/[id]/answers">) {
  const { supabase } = await requireUser();
  const project = await getProject(supabase, (await params).id);
  if (!project) notFound();
  const home = `/projects/${project.id}`;
  // Setup comes first.
  if (chooseStep(project.steps_done, undefined)) redirect(home);

  const old = project.rules === 1 ? await getDiscovery(supabase, project.id) : null;
  const interview = old ? null : await getInterview(supabase, project.id);
  const details = [
    { label: "Project name", value: project.name, step: 1 },
    { label: "Building", value: PROJECT_TYPES[project.type as ProjectType], step: 2 },
    { label: "Company", value: project.company || "Not given", step: 3 },
    { label: "Your role", value: project.client_role || "Not given", step: 3 },
  ];
  const link =
    "text-pine inline-flex min-h-11 items-center font-semibold underline underline-offset-4";
  return (
    <>
      <Link href={home} className={`${link} mb-2 break-words`}>
        Back to {project.name}
      </Link>
      <PageHeader title={interview || old ? "Your answers and details" : "Project details"} />
      <div className="grid gap-10">
        <Panel title="Project details">
          <dl className="divide-rule divide-y">
            {details.map(({ label, value, step }) => (
              <div
                key={label}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-2 sm:grid-cols-[10rem_1fr_auto]"
              >
                <dt className="text-muted text-sm">{label}</dt>
                <dd className="row-start-2 min-w-0 break-words sm:row-start-auto">{value}</dd>
                <dd className="row-span-2 sm:row-span-1">
                  <Link href={`${home}?step=${step}`} className={link}>
                    Edit<span className="sr-only"> {label.toLowerCase()}</span>
                  </Link>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="Your idea, in your words">
          <blockquote className="max-w-2xl text-lg leading-relaxed break-words whitespace-pre-wrap">
            <mark className="marker">{project.idea}</mark>
          </blockquote>
        </Panel>
        {interview ? (
          <>
            <LeftOut project={project.id} skips={interview.skips} />
            <InterviewAnswers project={project.id} questions={interview.questions} />
          </>
        ) : old ? (
          <Answers project={project.id} questions={old.questions} />
        ) : null}
      </div>
    </>
  );
}
