import type { CSSProperties } from "react";
import { titleOf } from "./categories";
import type { DraftLine } from "./queries";

const at = (ms: number) => ({ "--at": `${ms}ms` }) as CSSProperties;
const short = (text: string) => (text.length > 110 ? `${text.slice(0, 110).trimEnd()}…` : text);

/**
 * The client's document, taking shape beside the questions, so that every answer
 * visibly adds something. Yellow marks only words the client wrote.
 */
export function DraftDocument({
  idea,
  lines,
  latest,
}: {
  idea: string;
  /** Newest first. */
  lines: DraftLine[];
  /** The newest response, to show what it added. */
  latest: string | null;
}) {
  const fresh = lines.filter(({ evidence }) =>
    evidence.some(({ response }) => response === latest),
  );
  const added = (fresh.length > 0 ? fresh : lines).slice(0, 2);
  const before = lines.filter((line) => !added.includes(line)).slice(0, 4);
  return (
    <aside
      aria-labelledby="draft-title"
      className="bg-mist @container px-5 py-8 sm:px-8 lg:px-12 xl:px-6 2xl:px-12"
    >
      {/* A short sheet sits in the middle of its pane. A long one starts at the top. */}
      <div className="mx-auto flex max-w-3xl flex-col justify-center xl:sticky xl:top-8 xl:min-h-[calc(100dvh-4rem)]">
        <div className="folded bg-white px-5 pt-7 pb-8 @md:px-8 @xl:px-12 @xl:pt-11 @xl:pb-12">
          <h2 id="draft-title" className="pr-8 text-2xl leading-tight @xl:text-4xl">
            {lines.length > 0 ? "Your document is taking shape" : "Your document starts here"}
          </h2>
          <p className="bg-clay-wash text-clay mt-3 inline-block rounded-sm px-2 py-1 text-sm font-semibold">
            Draft. You approve it at the end.
          </p>

          {lines.length === 0 ? (
            <div className="mt-6">
              <h3 className="text-base">Your idea</h3>
              <blockquote className="mt-1.5 text-lg leading-relaxed break-words @xl:text-2xl @xl:leading-relaxed">
                <mark className="marker" style={at(500)}>
                  {short(idea)}
                </mark>
              </blockquote>
              <p className="text-muted mt-4 leading-relaxed">
                Each answer adds a line here, next to the words it came from.
              </p>
            </div>
          ) : (
            <>
              <h3 className="mt-6 text-base">{fresh.length > 0 ? "Just added" : "So far"}</h3>
              <ul className="mt-2 grid gap-5">
                {added.map(({ id, item, statement, evidence }, index) => {
                  const proof = evidence.find(({ response }) => response === latest) ?? evidence[0];
                  return (
                    <li key={id} className="write-in" style={at(200 + index * 350)}>
                      <p className="text-muted text-sm">{titleOf(item)}</p>
                      <p className="mt-0.5 text-lg leading-snug font-semibold break-words @xl:text-2xl">
                        {statement}
                      </p>
                      {proof ? (
                        <p className="mt-1.5 leading-relaxed break-words @xl:mt-2 @xl:text-lg">
                          <span className="text-muted">
                            {proof.written ? "You wrote:" : "You chose:"}
                          </span>{" "}
                          {proof.written ? (
                            <mark className="marker" style={at(1_000 + index * 350)}>
                              {short(proof.quote)}
                            </mark>
                          ) : (
                            short(proof.quote)
                          )}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {before.length > 0 ? (
                <>
                  <h3 className="border-rule mt-6 border-t pt-5 text-base">Already there</h3>
                  <ul className="mt-2 grid gap-3 @xl:grid-cols-2 @xl:gap-x-8 @xl:gap-y-5">
                    {before.map(({ id, item, statement }) => (
                      <li key={id} className="leading-snug break-words">
                        <span className="text-muted block text-sm">{titleOf(item)}</span>
                        {statement}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </>
          )}

          {/* Room for what comes next. */}
          <div aria-hidden className="mt-7 grid gap-2.5">
            <span className="bg-mist h-2.5 w-full rounded-sm" />
            <span className="bg-mist h-2.5 w-10/12 rounded-sm" />
            <span className="bg-mist h-2.5 w-7/12 rounded-sm" />
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed">
          Every answer is saved. Stop whenever you like and carry on from the same place.
        </p>
      </div>
    </aside>
  );
}
