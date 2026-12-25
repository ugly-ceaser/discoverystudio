import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TopicProgress } from "../topic-progress";
import { findCategory, findItem, FOUR_PARTS } from "./categories";
import { DraftDocument } from "./draft-document";
import { progress } from "./engine";
import { getDraftLines, getInterview } from "./queries";
import { ResponseForm } from "./response-form";
import { StillReading } from "./still-reading";
import { TopicBanner } from "./topic-banner";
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
  project: { id: string; name: string | null; idea: string };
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
  // The interview above was read as this person, so the project is theirs.
  const lines = await getDraftLines(project.id);
  const latest = questions.findLast(({ response }) => response)?.response?.id ?? null;
  const previous = questions[questions.indexOf(question) - 1];
  return (
    // Two panes that fill the window: the question, and the document it is building.
    <div
      data-fill
      className="xl:grid xl:min-h-dvh xl:grid-cols-[62%_1fr] 2xl:grid-cols-[min(58%,72rem)_1fr]"
    >
      <div className="@container min-w-0 px-5 py-8 sm:px-8 lg:px-12 xl:px-10 2xl:px-14">
        <p className="text-muted mb-3 text-sm font-semibold break-words">{project.name}</p>
        <TopicProgress topics={progress(rules, question.category)} />
        {category ? (
          <div className="mt-4">
            <TopicBanner
              category={category}
              area={rules.version >= FOUR_PARTS ? (findItem(question.item)?.title ?? null) : null}
            />
          </div>
        ) : null}
        <div className="mt-2 mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-6">
          <p className="text-muted text-sm">{earlier ? "Changing an earlier answer" : null}</p>
          {previous ? (
            <Link
              href={`${home}/discovery?question=${previous.id}`}
              className="text-pine inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            >
              Previous question
            </Link>
          ) : null}
        </div>
        <ResponseForm
          key={earlier ?? "open"}
          project={project.id}
          question={question}
          {...(earlier
            ? { back: active ? `${home}/discovery` : `${home}/answers` }
            : { version: interview.version })}
        />
      </div>
      <DraftDocument idea={project.idea} lines={lines} latest={latest} />
    </div>
  );
}
