import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DataList } from "@/components/ui/data-list";
import { Panel } from "@/components/ui/panel";
import { findTopic } from "@/features/discovery/engine";
import { findCategory } from "@/features/discovery/interview/categories";
import { titleOf } from "@/features/discovery/interview/checks";
import type { LoadedInterview } from "@/features/discovery/interview/queries";
import { getReview, type ReviewLine } from "@/features/discovery/interview/review";
import { getSuggestions } from "@/features/discovery/interview/suggestions";
import type { Discovery } from "@/features/discovery/queries";
import { longDate } from "@/lib/date";
import { createAdminClient } from "@/lib/supabase/admin";
import { ReopenForm, ResendForm } from "./forms";
import { actionColumns, AiTable, paymentColumns, textLink } from "./parts";
import { getProjectRecords } from "./queries";

/** The client's words behind a line. Yellow marks only what they wrote themselves. */
function Evidence({
  evidence,
  questions,
}: Pick<ReviewLine, "evidence"> & { questions: Map<string, string> }) {
  return (
    <ul className="grid gap-3">
      {evidence.map(({ response, written, quote }) => (
        <li key={`${response}-${quote}`} className="break-words">
          <p className="text-muted text-sm">
            {questions.get(response) ?? "Written by the client in the review"}
          </p>
          <p className="mt-0.5 leading-relaxed whitespace-pre-wrap">
            <span className="text-muted">{written ? "Wrote:" : "Chose:"}</span>{" "}
            {written ? <mark className="marker">{quote}</mark> : quote}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Line({ line, questions }: { line: ReviewLine; questions: Map<string, string> }) {
  const { item, statement, classification } = line;
  return (
    <li className="border-rule grid gap-x-10 gap-y-3 border-t py-5 lg:grid-cols-2">
      <div className="min-w-0">
        <h3 className="text-muted text-sm font-normal tracking-normal">{titleOf(item)}</h3>
        <p className="mt-1 mb-2 leading-snug font-semibold break-words whitespace-pre-wrap">
          {statement}
        </p>
        {classification === "CLIENT_CONFIRMED" ? (
          <Badge tone="confirmed">Approved by the client</Badge>
        ) : classification === "UNRESOLVED" ? (
          <Badge tone="suggested">Unclear</Badge>
        ) : (
          <Badge tone="suggested">Waiting for the client</Badge>
        )}
      </div>
      <div className="min-w-0">
        <Evidence evidence={line.evidence} questions={questions} />
      </div>
    </li>
  );
}

const decisions = {
  waiting: { tone: "suggested", text: "Waiting for the client" },
  accepted: { tone: "confirmed", text: "Accepted by the client" },
  refused: { tone: "neutral", text: "Refused by the client" },
} as const;

/** Every requirement beside the words it rests on. Nothing here can be changed. */
export async function Requirements({
  project,
  interview,
}: {
  project: string;
  interview: LoadedInterview | null;
}) {
  if (!interview) return <p>There are no requirements for this project yet.</p>;
  const [{ topics }, suggestions] = await Promise.all([
    getReview(project, interview),
    getSuggestions(createAdminClient(), project),
  ]);
  const questions = new Map(
    interview.questions.flatMap(({ text, response }) => (response ? [[response.id, text]] : [])),
  );
  const shown = topics.filter(({ lines, points }) => lines.length + points.length > 0);
  if (shown.length === 0) return <p>There are no requirements for this project yet.</p>;
  return (
    <div className="grid gap-10">
      {shown.map(({ key, title, lines, points }) => (
        <Panel key={key} title={title}>
          <ul>
            {[...lines, ...points].map((line) => (
              <Line key={line.id} line={line} questions={questions} />
            ))}
          </ul>
        </Panel>
      ))}
      {suggestions.length > 0 ? (
        <Panel
          title="Our suggestions"
          description="Written by AI. Only the ones the client accepted are in the document."
        >
          <ul>
            {suggestions.map(({ id, title, statement, own_words, status }) => (
              <li key={id} className="border-rule border-t py-4">
                <h3 className="text-base">{title}</h3>
                <p className="mt-1 mb-2 max-w-prose break-words whitespace-pre-wrap">
                  {own_words ? <mark className="marker">{own_words}</mark> : statement}
                </p>
                <Badge tone={decisions[status].tone}>{decisions[status].text}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

const noAnswer: Record<string, string> = {
  open: "Not answered yet",
  unanswered: "Not answered",
  skipped: "Skipped",
  unsure: "Not sure",
  not_applicable: "Doesn’t apply",
};

/** Every question the client saw, in order, with the answer that counts now. */
export function Answers({
  interview,
  old,
}: {
  interview: LoadedInterview | null;
  old: Discovery | null;
}) {
  const rows = interview
    ? interview.questions.map(({ response, category, revised, source, ...question }) => ({
        ...question,
        topic: findCategory(category)?.title,
        written: response?.text ?? "",
        chosen: response?.chosen ?? [],
        revised,
        ai: source === "ai",
      }))
    : (old?.questions ?? []).map(({ answer, topic, corrected, ...question }) => ({
        ...question,
        topic: findTopic(topic)?.title,
        written: answer?.text ?? "",
        chosen: [],
        revised: corrected,
        ai: false,
      }));
  if (rows.length === 0) return <p>The client hasn’t started answering.</p>;
  return (
    <ol className="border-rule border-b">
      {rows.map(({ id, sequence, topic, text, status, written, chosen, revised, ai }) => (
        <li key={id} className="border-rule grid gap-x-10 gap-y-2 border-t py-5 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="text-muted text-sm">
              {sequence}. {topic}
              {ai ? ", written by AI" : null}
            </p>
            <h2 className="mt-1 text-base break-words">{text}</h2>
          </div>
          <div className="min-w-0 leading-relaxed break-words">
            {chosen.length > 0 ? (
              <p>
                <span className="text-muted">Chose:</span> {chosen.join("; ")}
              </p>
            ) : null}
            {written ? (
              <p className="whitespace-pre-wrap">
                <mark className="marker">{written}</mark>
              </p>
            ) : null}
            {!written && chosen.length === 0 ? (
              <p className="text-muted">{noAnswer[status] ?? "No answer"}</p>
            ) : null}
            {revised ? (
              <p className="text-muted mt-1 text-sm">Changed by the client since.</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Documents, payments, AI use, and the two things an admin can do. */
export async function Records({
  project,
  shared,
}: {
  project: string;
  /** Whether the client lets us read the documents. */
  shared: boolean;
}) {
  const { documents, payments, ai, actions, session } = await getProjectRecords(project);
  const finished = session && ["review", "approved"].includes(session.state);
  return (
    <div className="grid gap-12">
      <Panel title="Approved documents">
        {documents.length === 0 ? (
          <p className="text-muted">The client hasn’t approved a document yet.</p>
        ) : (
          <ul className="grid gap-1">
            {documents.map(({ version, approved_at }) => (
              <li key={version}>
                {shared ? (
                  <Link
                    prefetch={false}
                    href={`/admin/projects/${project}/document?version=${version}`}
                    className={`${textLink} inline-flex min-h-11 items-center`}
                  >
                    Version {version}, approved {longDate(approved_at)}
                  </Link>
                ) : (
                  <>
                    Version {version}, approved {longDate(approved_at)}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Payments">
        <DataList
          caption="Payments"
          rows={payments}
          rowKey={({ id }) => id}
          empty={<p className="text-muted">No payments yet.</p>}
          columns={[
            { key: "version", header: "Version", cell: ({ version }) => version },
            ...paymentColumns,
            {
              key: "resend",
              header: "Send",
              cell: ({ status, reference, version }) =>
                status === "paid" ? <ResendForm reference={reference} version={version} /> : "–",
            },
          ]}
        />
      </Panel>
      <Panel title="AI use">
        <AiTable rows={ai} caption="AI use for this project" />
      </Panel>
      {finished ? (
        <Panel
          title="Reopen the interview"
          description={
            session.state === "approved"
              ? "The client can answer up to 5 more questions. Their answers stay, but they have to approve again. Approved documents don’t change."
              : "The client can answer up to 5 more questions. Their answers stay."
          }
        >
          <ReopenForm key={session.version} project={project} version={session.version} />
        </Panel>
      ) : null}
      <Panel title="What admins did">
        <DataList
          caption="What admins did"
          rows={actions}
          rowKey={({ id }) => id}
          columns={actionColumns}
          empty={<p className="text-muted">Nothing yet.</p>}
        />
      </Panel>
    </div>
  );
}
