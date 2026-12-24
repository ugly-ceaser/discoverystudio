import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { categories } from "./categories";
import type { ResponseKind } from "./engine";
import type { InterviewQuestion } from "./queries";

const words: Record<Exclude<ResponseKind, "answered">, string> = {
  unsure: "You weren’t sure",
  not_applicable: "Doesn’t apply",
  skipped: "Skipped",
};

/** Everything the client has said, by category, with each kind of response kept apart. */
export function InterviewAnswers({
  project,
  questions,
}: {
  project: string;
  questions: InterviewQuestion[];
}) {
  const done = questions.filter(({ status }) => status !== "open");
  if (done.length === 0) return null;
  return (
    <Panel title="Your answers" description="Change anything that isn’t right.">
      {categories.map(({ key, title }) => {
        const mine = done.filter(({ category }) => category === key);
        return mine.length === 0 ? null : (
          <section key={key} className="mt-8 first-of-type:mt-2">
            <h3 className="text-xl">{title}</h3>
            <ul className="divide-rule divide-y">
              {mine.map(({ id, text, response, revised }) => (
                <li key={id} className="flex flex-wrap items-start justify-between gap-x-6 py-5">
                  <div className="max-w-2xl min-w-0 flex-1 basis-64">
                    <h4 id={`q-${id}`} className="text-pine font-semibold">
                      {text}
                    </h4>
                    {response?.kind === "answered" ? null : (
                      <p className="text-muted mt-1">
                        {response ? words[response.kind as keyof typeof words] : "Not answered"}
                      </p>
                    )}
                    {response && response.chosen.length > 0 ? (
                      <p className="mt-1 leading-relaxed">
                        <span className="text-muted">You chose:</span> {response.chosen.join("; ")}
                      </p>
                    ) : null}
                    {response?.text ? (
                      <p className="mt-1 leading-relaxed break-words whitespace-pre-wrap">
                        {response.text}
                      </p>
                    ) : null}
                    {revised ? (
                      <p className="text-muted mt-1 text-sm">
                        Changed. Your earlier answer is kept too.
                      </p>
                    ) : null}
                  </div>
                  <ButtonLink
                    href={`/projects/${project}/discovery?question=${id}`}
                    variant="quiet"
                    aria-describedby={`q-${id}`}
                  >
                    {response && response.kind !== "skipped" ? "Change" : "Answer"}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </Panel>
  );
}
