import { Fragment } from "react";
import { Badge } from "@/components/ui/badge";
import { longDate } from "@/lib/date";
import { BlueprintSheet } from "./blueprint-sheet";
import {
  contentsOf,
  documentName,
  factsOf,
  openReasons,
  sectionsIn,
  type DocumentContent,
  type DocumentSection,
} from "./document";

type Quotes = DocumentContent["open"][number]["quotes"];

/** Where a line comes from. Yellow marks only words the client wrote. */
function Source({ quotes, linked = true }: { quotes: Quotes; linked?: boolean }) {
  return (
    <ul className="grid gap-1.5 text-sm">
      {quotes.map(({ written, quote, answer }, index) => (
        <li key={index} className="leading-relaxed break-words whitespace-pre-wrap">
          <span className="text-muted">{written ? "Client wrote:" : "Client chose:"}</span>{" "}
          {written ? <mark className="marker">{quote}</mark> : quote}
          {answer && linked ? (
            <>
              {" "}
              <a
                href={`#answer-${answer}`}
                className="text-pine inline-block py-0.5 whitespace-nowrap underline underline-offset-4"
              >
                Answer {answer}
              </a>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const row = "border-rule grid gap-x-10 gap-y-3 border-t py-4 @3xl:grid-cols-[3fr_2fr]";

/** One line: the requirement, and beside it where it comes from. */
function Line({ line }: { line: DocumentSection["lines"][number] }) {
  const { ref, about, text, asked, own, quotes, suggested, changed, means, from } = line;
  return (
    <li className={row}>
      <div className="flex min-w-0 gap-4">
        <span className="text-muted w-11 shrink-0 pt-0.5 text-sm tabular-nums">{ref}</span>
        <div className="min-w-0">
          <p className="text-muted text-sm">{about}</p>
          {asked ? <p className="mt-0.5">{asked}</p> : null}
          <p className="mt-0.5 leading-snug font-semibold break-words whitespace-pre-wrap @3xl:text-lg">
            {text}
          </p>
        </div>
      </div>
      <div className="min-w-0 pl-15 @3xl:pt-5 @3xl:pl-0">
        {suggested ? (
          <div className="text-sm leading-relaxed">
            <p className="text-clay font-semibold">
              Suggested by us, {changed ? "reworded and accepted" : "accepted"} by the client
            </p>
            {means ? <p className="mt-1 break-words">{means}</p> : null}
            {from && from.length > 0 ? (
              <p className="text-muted mt-1">Follows from {from.join(", ")}</p>
            ) : null}
          </div>
        ) : own ? (
          <p className="text-muted text-sm">Written by the client in the review.</p>
        ) : (
          <Source quotes={quotes} />
        )}
      </div>
    </li>
  );
}

/** What the app itself puts into a section. */
function Block({
  block,
  content,
  approvedAt,
  version,
}: {
  block: NonNullable<DocumentSection["block"]>;
  content: DocumentContent;
  approvedAt: string | null;
  version: number;
}) {
  const { idea, open, leftOut, answers, history = [], omitted = [] } = content;
  switch (block) {
    case "information":
      return (
        <>
          <ul className="mt-4 grid gap-1">
            {history.map((one) => (
              <li key={one.version}>
                Version {one.version}, approved {longDate(one.approvedAt)}
              </li>
            ))}
            <li className="font-semibold">
              Version {version},{" "}
              {approvedAt ? `approved ${longDate(approvedAt)}` : "waiting for approval"}
            </li>
          </ul>
          {omitted.length > 0 ? (
            <p className="mt-4 max-w-prose leading-relaxed">
              Section numbers are the same in every document. These have nothing to say about this
              product, so they are left out: {omitted.join("; ")}.
            </p>
          ) : null}
        </>
      );
    case "contents":
      return (
        <ul className="mt-4 gap-x-10 @3xl:columns-2">
          {contentsOf(content).map(({ id, title, opens }) => (
            <li key={id} className="break-inside-avoid">
              {opens ? <p className="text-muted pt-3 text-sm">{opens}</p> : null}
              <a
                href={`#${id}`}
                className="inline-flex min-h-8 items-center underline-offset-4 hover:underline"
              >
                {title}
              </a>
            </li>
          ))}
        </ul>
      );
    case "idea":
      return (
        <blockquote className="mt-4 mb-6 max-w-3xl text-lg leading-relaxed break-words whitespace-pre-wrap">
          <mark className="marker">{idea}</mark>
        </blockquote>
      );
    case "open":
      return (
        <>
          <p className="mt-2 max-w-prose">
            These are not requirements. They need an answer before or during the build.
          </p>
          <ul className="mt-4">
            {open.map(({ topic, about, why, detail, quotes }, index) => (
              <li key={index} className={row}>
                <div className="min-w-0">
                  <p className="text-muted text-sm">{topic}</p>
                  <p className="mt-0.5 leading-snug font-semibold break-words">{about}</p>
                  {detail ? <p className="mt-1 break-words">{detail}</p> : null}
                </div>
                <div className="min-w-0">
                  <p className="text-clay mb-1.5 text-sm font-semibold">{openReasons[why]}</p>
                  <Source quotes={quotes} />
                </div>
              </li>
            ))}
          </ul>
        </>
      );
    case "left_out":
      return (
        <ul className="mt-4">
          {leftOut.map(({ title, reason, quotes }) => (
            <li key={title} className={row}>
              <div className="min-w-0">
                <p className="leading-snug font-semibold break-words">{title}</p>
                <p className="mt-1 break-words">
                  {reason ?? "The client said this doesn’t apply."}
                </p>
              </div>
              <Source quotes={quotes} linked={false} />
            </li>
          ))}
        </ul>
      );
    case "answers":
      return (
        <>
          <p className="mt-2 max-w-prose">
            The client’s answers in full, for every answer the requirements rest on.
          </p>
          <ol className="mt-4">
            {answers.map(({ number, question, chosen, text }) => (
              <li
                key={number}
                id={`answer-${number}`}
                className="border-rule flex scroll-mt-6 gap-4 border-t py-4"
              >
                <span className="text-muted w-9 shrink-0 pt-0.5 text-sm tabular-nums">
                  {number}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold break-words">{question}</p>
                  {chosen.length > 0 ? (
                    <p className="mt-1 break-words">
                      <span className="text-muted">Chose:</span> {chosen.join("; ")}
                    </p>
                  ) : null}
                  {text ? (
                    <p className="mt-1 max-w-3xl leading-relaxed break-words whitespace-pre-wrap">
                      {text}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </>
      );
  }
}

/** The form of the versions that were approved before the Product Blueprint. */
const Sections = ({
  content,
  approvedAt,
  version,
}: {
  content: DocumentContent;
  approvedAt: string | null;
  version: number;
}) =>
  sectionsIn(content).map(({ id, heading, opens, lines, block, undecided }) => (
    <Fragment key={id}>
      {opens ? <p className="text-muted mt-16 -mb-6 font-semibold">{opens}</p> : null}
      <section aria-labelledby={id} className="border-pine mt-12 border-t-2 pt-5">
        <h2 id={id} className="scroll-mt-6 text-2xl @3xl:text-3xl">
          {heading}
        </h2>
        {block ? (
          <Block block={block} content={content} approvedAt={approvedAt} version={version} />
        ) : null}
        {lines.length > 0 ? (
          <ul className="mt-4">
            {lines.map((line) => (
              <Line key={line.id} line={line} />
            ))}
          </ul>
        ) : null}
        {undecided ? (
          <p className="mt-3 max-w-prose">
            Still to be decided. See{" "}
            <a href="#doc-open" className="text-pine underline underline-offset-4">
              the unresolved questions
            </a>
            .
          </p>
        ) : null}
      </section>
    </Fragment>
  ));

export function DocumentSheet({
  content,
  version,
  approvedAt,
}: {
  content: DocumentContent;
  version: number;
  /** Null while it waits for the client's approval. */
  approvedAt: string | null;
}) {
  const { name } = content;
  return (
    <article className="folded @container bg-white px-5 pt-9 pb-14 sm:px-10 2xl:px-16 2xl:pt-14">
      <div className="flex flex-wrap items-center gap-3 pr-8">
        <p className="font-semibold">{documentName(content)}</p>
        {approvedAt ? (
          <Badge tone="confirmed">Approved {longDate(approvedAt)}</Badge>
        ) : (
          <Badge tone="suggested">Waiting for your approval</Badge>
        )}
      </div>
      <h1 className="mt-3 text-4xl leading-[1.05] break-words @3xl:text-6xl">{name}</h1>
      <dl className="mt-7 flex flex-wrap gap-x-12 gap-y-4">
        {factsOf(content, version).map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted text-sm">{label}</dt>
            <dd className="font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>

      {content.blueprint ? (
        <BlueprintSheet content={content} blueprint={content.blueprint} />
      ) : (
        <Sections content={content} approvedAt={approvedAt} version={version} />
      )}
    </article>
  );
}
