import {
  headings,
  mark as markOf,
  openIn,
  sourcesOf,
  type Blueprint,
  type BlueprintGroup,
} from "./blueprint";
import { type DocumentContent, type DocumentSection } from "./document";

const entry = "grid grid-cols-[2.75rem_1fr] gap-x-2 py-2";
const mark = "text-muted pt-1 text-sm tabular-nums";

const Ours = ({ changed }: { changed: boolean }) => (
  <span className="text-muted ml-2 text-sm font-normal">{markOf(changed)}</span>
);

function Requirement({
  line,
  heading,
}: {
  line: DocumentSection["lines"][number];
  heading: string | null;
}) {
  const { ref, asked, text, suggested, changed } = line;
  return (
    <li id={`point-${ref}`} className={`${entry} scroll-mt-6`}>
      <span className={mark}>{ref}</span>
      <div className="min-w-0 break-words">
        {heading ? (
          <p className="font-semibold">
            {heading}
            {suggested ? <Ours changed={Boolean(changed)} /> : null}
          </p>
        ) : null}
        {asked ? <p className="text-muted text-sm">{asked}</p> : null}
        <p className="whitespace-pre-wrap">{text}</p>
      </div>
    </li>
  );
}

function Group({ group, content }: { group: BlueprintGroup; content: DocumentContent }) {
  const { title, lines, block } = group;
  const above = headings(group);
  return (
    <div className="mt-9">
      <h3 className="text-xl">{title}</h3>
      {block === "idea" ? (
        <blockquote className="mt-3 mb-4 text-xl leading-relaxed break-words whitespace-pre-wrap">
          <mark className="marker">{content.idea}</mark>
          <footer className="text-muted mt-2 text-sm">Your idea, as you first wrote it.</footer>
        </blockquote>
      ) : null}
      <ul className="mt-2">
        {lines.map((line, index) => (
          <Requirement key={line.id} line={line} heading={above[index]!} />
        ))}
        {block === "left_out"
          ? content.leftOut.map(({ title, reason }, index) => (
              <li key={`out-${index}`} className={entry}>
                <span aria-hidden className={mark}>
                  –
                </span>
                <div className="min-w-0 break-words">
                  <p className="font-semibold">{title}</p>
                  <p>{reason ?? "You said this doesn’t apply."}</p>
                </div>
              </li>
            ))
          : null}
        {block === "open"
          ? openIn(content).map(({ title, text, why }, index) => (
              <li key={`open-${index}`} className={entry}>
                <span aria-hidden className={mark}>
                  ?
                </span>
                <div className="min-w-0 break-words">
                  <p className="font-semibold">{title}</p>
                  <p>{text}</p>
                  {why ? <p className="text-clay mt-0.5 text-sm">{why}</p> : null}
                </div>
              </li>
            ))
          : null}
      </ul>
    </div>
  );
}

/** The Product Blueprint on the page. The PDF has the same words in the same order. */
export function BlueprintSheet({
  content,
  blueprint,
}: {
  content: DocumentContent;
  blueprint: Blueprint;
}) {
  const { glance, chapters } = blueprint;
  const sources = sourcesOf(content, blueprint);
  return (
    <div className="max-w-3xl text-[1.0625rem] leading-relaxed">
      {glance.length > 0 ? (
        <section aria-labelledby="doc-glance" className="mt-14">
          <h2 id="doc-glance" className="text-2xl @3xl:text-3xl">
            At a glance
          </h2>
          <dl className="mt-5 grid gap-5">
            {glance.map(({ title, text, ours }) => (
              <div key={title}>
                <dt className="text-pine font-semibold">
                  {title}
                  {ours ? <Ours changed={ours === "changed"} /> : null}
                </dt>
                <dd className="mt-0.5 text-lg break-words">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {chapters.map(({ key, number, title, groups }) => (
        <section key={key} aria-labelledby={`doc-${key}`} className="mt-16">
          <span aria-hidden className="bg-highlight block h-1.5 w-10" />
          <h2 id={`doc-${key}`} className="mt-4 scroll-mt-6 text-3xl @3xl:text-4xl">
            {number} {title}
          </h2>
          {groups.map((group) => (
            <Group key={group.title} group={group} content={content} />
          ))}
        </section>
      ))}

      {sources.length > 0 ? (
        <details className="border-rule mt-16 border-t pt-4">
          <summary className="min-h-11 cursor-pointer py-2 text-xl font-semibold">
            Where this comes from
          </summary>
          <p className="mt-2">
            Your answers in full, with the numbers of the points that rest on each.
          </p>
          <ul className="mt-4 grid gap-5 text-base">
            {sources.map(({ number, question, chosen, text, supports }) => (
              <li key={number} className="break-words">
                <p className="font-semibold">{question}</p>
                {chosen.length > 0 ? <p>You chose: {chosen.join("; ")}</p> : null}
                {text ? (
                  <p className="whitespace-pre-wrap">
                    <mark className="marker">{text}</mark>
                  </p>
                ) : null}
                <p className="text-muted text-sm">Behind {supports.join(", ")}</p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
