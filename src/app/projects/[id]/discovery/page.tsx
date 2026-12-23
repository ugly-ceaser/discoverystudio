import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AnswerArt, PrioritiesArt, ScreenArt } from "@/components/brand/art";
import { findTopic, topicProgress } from "@/features/discovery/engine";
import { InterviewScreen } from "@/features/discovery/interview/screen";
import { getDiscovery } from "@/features/discovery/queries";
import { QuestionForm } from "@/features/discovery/question-form";
import { TopicProgress } from "@/features/discovery/topic-progress";
import { getProject } from "@/features/projects/queries";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Discovery" };

const art = [AnswerArt, ScreenArt, PrioritiesArt];

// Reading an answer with AI can take up to 30 seconds.
export const maxDuration = 60;

export default async function DiscoveryPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/discovery">) {
  const user = await requireUser();
  const { supabase } = user;
  const { id } = await params;
  const project = await getProject(supabase, id);
  if (!project) notFound();
  if (project.rules !== 1) {
    const { question } = await searchParams;
    const earlier = typeof question === "string" ? question : undefined;
    return <InterviewScreen project={project} user={user} earlier={earlier} />;
  }
  const discovery = await getDiscovery(supabase, id);
  const question = discovery?.questions.find(({ status }) => status === "open");
  if (!discovery || discovery.session.state !== "in_progress" || !question) {
    redirect(`/projects/${id}`);
  }

  const topic = findTopic(question.topic);
  const Art = art[topic?.groupIndex ?? 0]!;
  return (
    <>
      <p className="text-muted mb-3 text-sm font-semibold break-words">{project.name}</p>
      <TopicProgress topics={topicProgress(discovery.session, discovery.questions)} />
      <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_14rem]">
        <div className="min-w-0">
          <p className="text-pine mb-2 font-semibold">{topic?.title}</p>
          <QuestionForm project={id} version={discovery.session.version} question={question} />
        </div>
        <aside className="border-pine flex items-start gap-5 border-t-2 pt-5 lg:block lg:border-0 lg:pt-0">
          <Art className="size-20 shrink-0 lg:size-32" />
          <div className="lg:mt-5">
            <h2 className="text-base">What we hope to find</h2>
            <p className="mt-1 leading-relaxed">{topic?.find}</p>
          </div>
        </aside>
      </div>
    </>
  );
}
