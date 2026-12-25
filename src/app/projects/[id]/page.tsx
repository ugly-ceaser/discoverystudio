import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { getDiscovery } from "@/features/discovery/queries";
import { canAnswerMore, topicProgress } from "@/features/discovery/engine";
import { listDocuments } from "@/features/discovery/interview/document-queries";
import { nextTarget, progress, reopened } from "@/features/discovery/interview/engine";
import { getInterview } from "@/features/discovery/interview/queries";
import { getSummary } from "@/features/discovery/interview/summary";
import { SummaryView, SummaryWaiting } from "@/features/discovery/interview/summary-view";
import { DiscoveryStatus } from "@/features/discovery/status-card";
import { getProject } from "@/features/projects/queries";
import { chooseStep, PROJECT_TYPES, type ProjectType } from "@/features/projects/schema";
import { TeamAccess } from "@/features/projects/team-access";
import { SetupForm } from "@/features/projects/setup-form";
import { longDate } from "@/lib/date";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Project" };

// Opening the next question can include reading an answer with AI, and so can the summary.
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
  const building = PROJECT_TYPES[project.type as ProjectType];
  const link =
    "text-pine inline-flex min-h-11 items-center font-semibold underline underline-offset-4";
  const ownIdea = (
    <>
      <h2 className="mb-3 text-base tracking-normal">Your idea, in your words</h2>
      {idea}
    </>
  );
  return (
    // What the product is, with the next step beside it.
    <div
      data-fill
      className="xl:grid xl:min-h-dvh xl:grid-cols-[minmax(0,1fr)_23rem] xl:grid-rows-[auto_1fr]"
    >
      <header className="px-5 pt-8 pb-8 sm:px-8 lg:px-12 xl:pt-14 xl:pb-10">
        <h1 className="text-4xl leading-tight break-words sm:text-5xl">
          {project.name ?? "Your project"}
        </h1>
        <p className="text-muted mt-3 break-words">
          {building}
          {project.company ? `, for ${project.company}` : null}
        </p>
      </header>

      <aside
        aria-label="Next step"
        className="bg-mist px-5 py-8 sm:px-8 lg:px-12 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:px-8 xl:py-14"
      >
        <div className="max-w-md xl:sticky xl:top-14">
          {interview ? (
            <DiscoveryStatus
              project={project.id}
              state={interview.state}
              topics={progress(interview.rules, interview.open?.category ?? null)}
              canAnswerMore={nextTarget(reopened(interview.rules)) !== null}
              reviewable
              documented={documents.length > 0}
            />
          ) : old ? (
            <DiscoveryStatus
              project={project.id}
              state={old.session.state}
              topics={topicProgress(old.session, old.questions)}
              canAnswerMore={canAnswerMore(old.session, old.questions)}
            />
          ) : (
            <DiscoveryStatus project={project.id} state={null} idea={project.idea} />
          )}
          <ul className="border-rule mt-8 border-t pt-4">
            {documents[0] ? (
              <li>
                <Link
                  href={`/projects/${project.id}/document?version=${documents[0].version}`}
                  className={link}
                >
                  Approved document, {longDate(documents[0].approved_at)}
                </Link>
              </li>
            ) : null}
            <li>
              <Link href={`/projects/${project.id}/answers`} className={link}>
                {interview || old ? "Your answers and details" : "Project details"}
              </Link>
              {interview && interview.skips.length > 0 ? (
                <p className="text-muted text-sm">We left some topics out. See which ones there.</p>
              ) : null}
            </li>
          </ul>
          <TeamAccess project={project.id} until={project.shared_until} />
        </div>
      </aside>

      <article
        aria-label="About your product"
        className="px-5 py-10 sm:px-8 lg:px-12 xl:pt-0 xl:pb-16"
      >
        {interview || old ? (
          // The rest of the page does not wait for the writing.
          <Suspense fallback={<SummaryWaiting />}>
            <ProjectSummary project={project} interview={interview} old={old} empty={ownIdea} />
          </Suspense>
        ) : (
          ownIdea
        )}
      </article>
    </div>
  );
}

async function ProjectSummary({
  empty,
  project,
  interview,
  old,
}: {
  project: Parameters<typeof getSummary>[0];
  interview: Parameters<typeof getSummary>[1];
  old: Parameters<typeof getSummary>[2];
  /** Shown while there is nothing to describe yet. */
  empty: ReactNode;
}) {
  const summary = await getSummary(project, interview, old);
  return summary ? <SummaryView summary={summary} /> : empty;
}
