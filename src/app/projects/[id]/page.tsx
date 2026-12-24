import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Answers } from "@/features/discovery/answers";
import { getDiscovery } from "@/features/discovery/queries";
import { canAnswerMore, topicProgress } from "@/features/discovery/engine";
import { InterviewAnswers } from "@/features/discovery/interview/answers";
import { listDocuments } from "@/features/discovery/interview/document-queries";
import { LeftOut } from "@/features/discovery/interview/left-out";
import { nextTarget, progress, reopened } from "@/features/discovery/interview/engine";
import { getInterview } from "@/features/discovery/interview/queries";
import { DiscoveryStatus } from "@/features/discovery/status-card";
import { getProject } from "@/features/projects/queries";
import { chooseStep, PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import { SetupForm } from "@/features/projects/setup-form";
import { longDate } from "@/lib/date";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Project" };

// Opening the next question can include reading an answer with AI.
export const maxDuration = 60;

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const { supabase } = await requireUser();
  const project = await getProject(supabase, (await params).id);
  if (!project) notFound();

  const idea = (
    <blockquote className="max-w-2xl text-lg leading-relaxed break-words whitespace-pre-wrap">
      <mark className="marker">{project.idea}</mark>
    </blockquote>
  );
  const step = chooseStep(project.steps_done, (await searchParams).step);
  if (step) {
    return (
      <>
        <p className="text-muted mb-2 text-sm font-semibold">Your idea, in your words</p>
        {idea}
        <SetupForm id={project.id} step={step} stepsDone={project.steps_done} values={project} />
      </>
    );
  }

  const old = project.rules === 1 ? await getDiscovery(supabase, project.id) : null;
  const interview = old ? null : await getInterview(supabase, project.id);
  const documents = interview ? await listDocuments(supabase, project.id) : [];
  const details = [
    { label: "Project name", value: project.name, step: 1 },
    { label: "Building", value: PROJECT_TYPES[project.type as ProjectType], step: 2 },
    { label: "Company", value: project.company || "Not given", step: 3 },
    { label: "Your role", value: project.client_role || "Not given", step: 3 },
  ];
  return (
    <>
      <PageHeader title={project.name ?? "Your project"} />
      <div className="grid gap-10">
        {interview ? (
          <>
            <DiscoveryStatus
              project={project.id}
              state={interview.state}
              topics={progress(interview.rules, interview.open?.category ?? null)}
              canAnswerMore={nextTarget(reopened(interview.rules)) !== null}
              reviewable
            />
            {documents.length > 0 ? (
              <Panel
                title="Documents you approved"
                description="Each one stays as you approved it."
              >
                <ul>
                  {documents.map(({ version, approved_at }) => (
                    <li key={version}>
                      <Link
                        href={`/projects/${project.id}/document?version=${version}`}
                        className="text-pine inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                      >
                        Version {version}, {longDate(approved_at)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
            <LeftOut project={project.id} skips={interview.skips} />
            <InterviewAnswers project={project.id} questions={interview.questions} />
          </>
        ) : old ? (
          <>
            <DiscoveryStatus
              project={project.id}
              state={old.session.state}
              topics={topicProgress(old.session, old.questions)}
              canAnswerMore={canAnswerMore(old.session, old.questions)}
            />
            <Answers project={project.id} questions={old.questions} />
          </>
        ) : (
          <DiscoveryStatus project={project.id} state={null} idea={project.idea} />
        )}
        <Panel title="Your idea, in your words">{idea}</Panel>
        <Panel title="Project details">
          <dl className="divide-rule divide-y">
            {details.map(({ label, value, step: editStep }) => (
              <div
                key={label}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-2 sm:grid-cols-[10rem_1fr_auto]"
              >
                <dt className="text-muted text-sm">{label}</dt>
                <dd className="row-start-2 min-w-0 break-words sm:row-start-auto">{value}</dd>
                <dd className="row-span-2 sm:row-span-1">
                  <Link
                    href={`/projects/${project.id}?step=${editStep}`}
                    className="text-pine inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                  >
                    Edit<span className="sr-only"> {label.toLowerCase()}</span>
                  </Link>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}
