import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { longDate } from "@/lib/date";
import type { requireUser } from "@/server/auth";
import { beginDiscovery } from "../actions";
import { titleOf } from "./categories";
import { nextTarget, reopened } from "./engine";
import { LeftOut } from "./left-out";
import { getInterview } from "./queries";
import { getReview, type ReviewLine, type ReviewTopic } from "./review";
import {
  AddWords,
  ApproveAll,
  ApproveTopic,
  EditLine,
  Preparing,
  SettlePoint,
} from "./review-parts";

type User = Awaited<ReturnType<typeof requireUser>>;

/** What the client said. Yellow marks only words they wrote themselves. */
function Words({ evidence, all = false }: { evidence: ReviewLine["evidence"]; all?: boolean }) {
  return (
    <ul className="grid gap-2">
      {evidence.slice(0, all ? undefined : 3).map(({ response, written, quote }) => (
        <li
          key={`${response}-${quote}`}
          className="leading-relaxed break-words whitespace-pre-wrap"
        >
          <span className="text-muted">{written ? "You wrote:" : "You chose:"}</span>{" "}
          {written ? <mark className="marker">{quote}</mark> : quote}
        </li>
      ))}
    </ul>
  );
}

function Line({
  project,
  line,
  topic,
  question,
}: {
  project: string;
  line: ReviewLine;
  topic: string;
  /** For an answer that is shown as it was given. */
  question?: string;
}) {
  const { id, item, source, statement, evidence } = line;
  return (
    <li className="border-rule border-t py-5">
      <div className="grid gap-x-10 gap-y-3 @3xl:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-muted text-sm font-normal tracking-normal">{titleOf(item)}</h3>
          <p
            id={`line-${id}`}
            className="mt-1 text-lg leading-snug font-semibold break-words whitespace-pre-wrap"
          >
            {source === "answer" && question ? `Your answer to: ${question}` : statement}
          </p>
        </div>
        <div className="min-w-0 @3xl:pt-6">
          {source === "client" ? (
            <p className="text-muted">Your own wording, from this review.</p>
          ) : (
            <Words evidence={evidence} all={source === "answer"} />
          )}
        </div>
      </div>
      <EditLine project={project} finding={id} item={item} text={statement} topic={topic} />
    </li>
  );
}

function Topic({
  project,
  topic,
  questions,
}: {
  project: string;
  topic: ReviewTopic;
  questions: Map<string, string>;
}) {
  const { key, title, lines, points, unsure, unclear, notDiscussed, approved } = topic;
  const gaps = [
    { items: unclear, label: "Still unclear" },
    { items: unsure, label: "You weren’t sure" },
    { items: notDiscussed, label: "Not discussed" },
  ].filter(({ items }) => items.length > 0);
  const open = points.length > 0 || gaps.length > 0;
  return (
    <section aria-labelledby={`topic-${key}`} className="border-pine @container border-t-2 pt-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2
          id={`topic-${key}`}
          tabIndex={-1}
          className="scroll-mt-6 text-2xl outline-none @3xl:text-3xl"
        >
          {title}
        </h2>
        {approved ? (
          <Badge tone="confirmed">Approved</Badge>
        ) : lines.length > 0 ? (
          <Badge tone="suggested">Waiting for your approval</Badge>
        ) : null}
      </div>
      {lines.length > 0 ? (
        <ul>
          {lines.map((line) => (
            <Line
              key={line.id}
              project={project}
              line={line}
              topic={key}
              question={questions.get(line.evidence[0]?.response ?? "")}
            />
          ))}
        </ul>
      ) : null}
      {!open && lines.length === 0 ? (
        <p className="text-muted">You told us this doesn’t apply.</p>
      ) : null}
      {open ? (
        <div className="bg-clay-wash mt-2 rounded-md px-5 py-5 sm:px-6">
          <h3 className="text-clay text-base">Still open</h3>
          <ul className="divide-clay/20 mt-1 divide-y">
            {points.map(({ id, item, statement, evidence }) => (
              <li key={id} className="py-4">
                <p className="text-sm">{titleOf(item)}</p>
                <p id={`line-${id}`} className="mt-1 leading-snug font-semibold break-words">
                  {statement}
                </p>
                <div className="mt-2">
                  <Words evidence={evidence} />
                </div>
                <SettlePoint project={project} finding={id} item={item} topic={key} />
              </li>
            ))}
            {gaps.flatMap(({ items, label }) =>
              items.map((item) => (
                <li key={item.key} className="py-3">
                  <p id={`line-${item.key}`}>
                    <span className="font-semibold">{item.title}.</span> {label}.
                  </p>
                  <AddWords project={project} item={item.key} topic={key} />
                </li>
              )),
            )}
          </ul>
        </div>
      ) : null}
      {lines.length > 0 && !approved ? (
        <ApproveTopic
          project={project}
          category={key}
          title={title}
          findings={lines.map(({ id }) => id)}
        />
      ) : null}
    </section>
  );
}

/** Everything we understood beside the client's own words, for them to correct and approve. */
export async function ReviewScreen({
  project,
  user,
}: {
  project: { id: string; name: string | null };
  user: User;
}) {
  const home = `/projects/${project.id}`;
  const interview = await getInterview(user.supabase, project.id);
  if (interview?.state !== "review" && interview?.state !== "approved") redirect(home);
  // The interview was read as this person, so the project is theirs.
  const { ready, topics, approval } = await getReview(project.id, interview);
  const approvedAt = approval?.approved_at;
  if (!ready) return <Preparing project={project.id} />;

  const withLines = topics.filter(({ lines }) => lines.length > 0);
  const waiting = withLines.filter(({ approved }) => !approved);
  const hasOpen = topics.some(
    ({ points, unsure, unclear, notDiscussed }) =>
      points.length + unsure.length + unclear.length + notDiscussed.length > 0,
  );
  const questions = new Map(
    interview.questions.flatMap(({ text, response }) => (response ? [[response.id, text]] : [])),
  );
  const canAnswerMore = !approvedAt && nextTarget(reopened(interview.rules)) !== null;
  return (
    <div
      data-fill
      className="xl:grid xl:min-h-dvh xl:grid-cols-[1fr_24rem] 2xl:grid-cols-[1fr_30rem]"
    >
      <div className="min-w-0 px-5 py-8 sm:px-8 lg:px-12 xl:px-10 2xl:px-14">
        <Link
          href={home}
          className="text-pine inline-flex min-h-11 items-center text-sm font-semibold break-words underline underline-offset-4"
        >
          {project.name ?? "Your project"}
        </Link>
        <h1 className="mt-3 text-3xl leading-tight sm:text-5xl">
          {approvedAt ? "What you approved" : "Did we understand you?"}
        </h1>
        <p className="mt-4 max-w-prose text-lg leading-relaxed">
          {approvedAt
            ? "This is what your product document will be built from. You can still change it, and then you approve it again."
            : "Your product document is built from these lines. Each one sits beside the words it came from. Change what isn’t right, then approve each topic."}
        </p>
        <div className="mt-10 grid gap-14">
          {topics.map((topic) => (
            <Topic key={topic.key} project={project.id} topic={topic} questions={questions} />
          ))}
          <LeftOut project={project.id} skips={interview.skips} />
        </div>
      </div>
      <aside
        aria-labelledby="approval"
        className="bg-mist px-5 py-8 sm:px-8 lg:px-12 xl:px-8 2xl:px-12"
      >
        <div className="max-w-xl xl:sticky xl:top-8 xl:max-h-[calc(100dvh-4rem)] xl:overflow-y-auto xl:p-1">
          <h2 id="approval" tabIndex={-1} className="scroll-mt-6 text-2xl outline-none">
            {approvedAt ? "Approved by you" : "Your approval"}
          </h2>
          {withLines.length > 0 ? (
            <ul className="mt-3">
              {withLines.map(({ key, title, approved }) => (
                <li key={key}>
                  <a
                    href={`#topic-${key}`}
                    className="flex min-h-11 items-center gap-3 py-1.5 underline-offset-4 hover:underline"
                  >
                    <span
                      aria-hidden
                      className={`border-pine flex size-5 shrink-0 items-center justify-center rounded-sm border-2 ${approved ? "bg-pine text-white" : "bg-white"}`}
                    >
                      {approved ? <Check className="size-4" strokeWidth={3} /> : null}
                    </span>
                    {title}
                    <span className="sr-only">
                      {approved ? "(approved)" : "(waiting for your approval)"}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 leading-relaxed">
              There is nothing to approve yet. Answer some questions, or add what you know to the
              topics.
            </p>
          )}
          {hasOpen && withLines.length > 0 ? (
            <p className="border-rule mt-5 border-t pt-5 leading-relaxed">
              Anything still open goes into your document as an open question. You can settle it now
              or leave it.
            </p>
          ) : null}
          {approvedAt ? (
            <div className="border-rule mt-5 border-t pt-5">
              <p className="leading-relaxed">
                You approved this on {longDate(approvedAt)}. Next, see what we suggest for the
                decisions nobody has asked you about. Nothing goes in unless you say so.
              </p>
              <ButtonLink
                href={`${home}/suggestions`}
                className="mt-4 min-h-13 w-full px-8 text-base"
              >
                See our suggestions
              </ButtonLink>
              <ButtonLink
                href={`${home}/document`}
                variant="secondary"
                className="mt-3 min-h-12 w-full"
              >
                Read your document
              </ButtonLink>
            </div>
          ) : withLines.length > 0 ? (
            <ApproveAll
              project={project.id}
              version={interview.version}
              next={waiting[0] ? { key: waiting[0].key, title: waiting[0].title } : null}
            />
          ) : null}
          {canAnswerMore ? (
            <form action={beginDiscovery} className="mt-5">
              <input type="hidden" name="project" value={project.id} />
              <SubmitButton variant="secondary" pendingLabel="Opening…" className="min-h-12 w-full">
                Answer more questions
              </SubmitButton>
            </form>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
