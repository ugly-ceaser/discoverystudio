import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TopicProgress } from "../topic-progress";
import { stageArt } from "./art";
import { findCategory, stages } from "./categories";
import { progress } from "./engine";
import { getInterview } from "./queries";
import { ResponseForm } from "./response-form";
import { StillReading } from "./still-reading";
import { completeTurn } from "./turn";
import { createAdminClient } from "@/lib/supabase/admin";
import type { requireUser } from "@/server/auth";

type User = Awaited<ReturnType<typeof requireUser>>;

/** The open question, or an earlier one the client went back to. */
export async function InterviewScreen({
  project,
  user,
  earlier,
}: {
  project: { id: string; name: string | null };
  user: User;
  earlier?: string;
}) {
  const home = `/projects/${project.id}`;
  const interview = await getInterview(user.supabase, project.id);
  if (interview?.state === "thinking") {
    // Another request may still be choosing the next question. If it stopped halfway,
    // this page takes over. Only one page can.
    const { data: claim } = await createAdminClient().rpc("claim_turn", {
      p_project: project.id,
      p_user: user.id,
    });
    if (claim === "busy") return <StillReading />;
    if (claim === "ok")
      await completeTurn(project.id, user.id, { ...interview, version: interview.version + 1 });
    // Next reuses reads within one page load, so load the page again for the new question.
    redirect(`${home}/discovery`);
  }
  if (!interview) redirect(home);

  const { questions, open, rules, state } = interview;
  const active = state === "in_progress" && open !== null;
  if (!earlier && !active) redirect(home);
  const question = earlier ? questions.find(({ id }) => id === earlier) : open;
  if (!question) notFound();
  if (earlier && question === open) redirect(active ? `${home}/discovery` : home);

  const category = findCategory(question.category);
  const Art = stageArt[stages.findIndex(({ title }) => title === category?.stage)] ?? stageArt[0]!;
  const previous = questions[questions.indexOf(question) - 1];
  return (
    <>
      <p className="text-muted mb-3 text-sm font-semibold break-words">{project.name}</p>
      <TopicProgress topics={progress(rules, question.category)} />
      <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-x-6">
        <p className="text-muted text-sm">
          {earlier
            ? `Changing your answer to question ${question.sequence}`
            : `Question ${question.sequence} of up to ${rules.limits.total}`}
        </p>
        {previous ? (
          <Link
            href={`${home}/discovery?question=${previous.id}`}
            className="text-pine inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
          >
            Previous question
          </Link>
        ) : null}
      </div>
      <div className="mt-6 grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_14rem]">
        <div className="min-w-0">
          <p className="text-pine mb-2 font-semibold">{category?.title}</p>
          <ResponseForm
            key={earlier ?? "open"}
            project={project.id}
            question={question}
            {...(earlier
              ? { back: active ? `${home}/discovery` : home }
              : { version: interview.version })}
          />
        </div>
        <aside className="border-pine flex items-start gap-5 border-t-2 pt-5 lg:block lg:border-0 lg:pt-0">
          <Art className="size-20 shrink-0 lg:size-32" />
          <div className="lg:mt-5">
            <h2 className="text-base">What we hope to find</h2>
            <p className="mt-1 leading-relaxed">{category?.find}</p>
          </div>
        </aside>
      </div>
    </>
  );
}
