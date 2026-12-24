import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { longDate } from "@/lib/date";
import type { DocumentContent, OpenReason } from "./document";

const reasons: Record<OpenReason, string> = {
  unclear: "Still unclear",
  unsure: "The client isn’t sure yet",
  not_discussed: "Not discussed",
};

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

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-pine mt-12 border-t-2 pt-5">
      <h2 id={id} className="scroll-mt-6 text-2xl @3xl:text-3xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The links beside the document, in its own order. */
export function contentsOf({ topics, open, leftOut, answers }: DocumentContent) {
  return [
    { id: "doc-idea", title: "The idea" },
    ...topics.map(({ key, number, title }) => ({ id: `doc-${key}`, title: `${number}. ${title}` })),
    ...(open.length > 0 ? [{ id: "doc-open", title: "Open questions" }] : []),
    ...(leftOut.length > 0 ? [{ id: "doc-left-out", title: "Not part of this product" }] : []),
    ...(answers.length > 0 ? [{ id: "doc-answers", title: "The client’s answers" }] : []),
  ];
}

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
  const { name, building, company, role, idea, understoodAt, topics, open, leftOut, answers } =
    content;
  const facts = [
    { label: "Building", value: building },
    ...(company ? [{ label: "Company", value: company }] : []),
    ...(role ? [{ label: "Client’s role", value: role }] : []),
    { label: "Requirements confirmed", value: longDate(understoodAt) },
    { label: "Version", value: String(version) },
  ];
  return (
    <article className="folded @container bg-white px-5 pt-9 pb-14 sm:px-10 2xl:px-16 2xl:pt-14">
      <div className="flex flex-wrap items-center gap-3 pr-8">
        <p className="font-semibold">Product requirements document</p>
        {approvedAt ? (
          <Badge tone="confirmed">Approved {longDate(approvedAt)}</Badge>
        ) : (
          <Badge tone="suggested">Waiting for your approval</Badge>
        )}
      </div>
      <h1 className="mt-3 text-4xl leading-[1.05] break-words @3xl:text-6xl">{name}</h1>
      <dl className="mt-7 flex flex-wrap gap-x-12 gap-y-4">
        {facts.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted text-sm">{label}</dt>
            <dd className="font-semibold break-words">{value}</dd>
          </div>
        ))}
      </dl>

      <Section id="doc-idea" title="The idea">
        <blockquote className="mt-4 max-w-3xl text-lg leading-relaxed break-words whitespace-pre-wrap">
          <mark className="marker">{idea}</mark>
        </blockquote>
      </Section>

      {topics.map(({ key, number, title, lines }) => (
        <Section key={key} id={`doc-${key}`} title={`${number}. ${title}`}>
          <ul className="mt-4">
            {lines.map(({ id, ref, about, text, asked, own, quotes }) => (
              <li
                key={id}
                className="border-rule grid gap-x-10 gap-y-3 border-t py-4 @3xl:grid-cols-[3fr_2fr]"
              >
                <div className="flex min-w-0 gap-4">
                  <span className="text-muted w-9 shrink-0 pt-0.5 text-sm tabular-nums">{ref}</span>
                  <div className="min-w-0">
                    <p className="text-muted text-sm">{about}</p>
                    {asked ? <p className="mt-0.5">{asked}</p> : null}
                    <p className="mt-0.5 leading-snug font-semibold break-words whitespace-pre-wrap @3xl:text-lg">
                      {text}
                    </p>
                  </div>
                </div>
                <div className="min-w-0 pl-13 @3xl:pt-5 @3xl:pl-0">
                  {own ? (
                    <p className="text-muted text-sm">Written by the client in the review.</p>
                  ) : (
                    <Source quotes={quotes} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ))}

      {open.length > 0 ? (
        <Section id="doc-open" title="Open questions">
          <p className="mt-2 max-w-prose">
            These are not requirements. They need an answer before or during the build.
          </p>
          <ul className="mt-4">
            {open.map(({ topic, about, why, detail, quotes }, index) => (
              <li
                key={index}
                className="border-rule grid gap-x-10 gap-y-3 border-t py-4 @3xl:grid-cols-[3fr_2fr]"
              >
                <div className="min-w-0">
                  <p className="text-muted text-sm">{topic}</p>
                  <p className="mt-0.5 leading-snug font-semibold break-words">{about}</p>
                  {detail ? <p className="mt-1 break-words">{detail}</p> : null}
                </div>
                <div className="min-w-0">
                  <p className="text-clay mb-1.5 text-sm font-semibold">{reasons[why]}</p>
                  <Source quotes={quotes} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {leftOut.length > 0 ? (
        <Section id="doc-left-out" title="Not part of this product">
          <ul className="mt-4">
            {leftOut.map(({ title, reason, quotes }) => (
              <li
                key={title}
                className="border-rule grid gap-x-10 gap-y-3 border-t py-4 @3xl:grid-cols-[3fr_2fr]"
              >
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
        </Section>
      ) : null}

      {answers.length > 0 ? (
        <Section id="doc-answers" title="The client’s answers">
          <p className="mt-2 max-w-prose">In full, for every answer the requirements rest on.</p>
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
        </Section>
      ) : null}
    </article>
  );
}
