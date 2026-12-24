import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import type { requireUser } from "@/server/auth";
import { sectionsFor, suggestionParts } from "./master";
import { getInterview } from "./queries";
import { getReview } from "./review";
import { AcceptGroup, Decide, PreparingSuggestions } from "./suggestion-parts";
import { getSuggestions, missingParts, type Suggestion } from "./suggestions";

type User = Awaited<ReturnType<typeof requireUser>>;

const badges = {
  waiting: { tone: "suggested", text: "Your decision" },
  accepted: { tone: "confirmed", text: "Included" },
  refused: { tone: "neutral", text: "Left out" },
} as const;

function Entry({ project, one }: { project: string; one: Suggestion }) {
  const { id, title, statement, means, status, own_words } = one;
  const { tone, text } = badges[status];
  return (
    <li className="border-rule border-t py-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3 id={`suggestion-${id}`} tabIndex={-1} className="scroll-mt-6 text-lg outline-none">
          {title}
        </h3>
        <Badge tone={tone}>{text}</Badge>
      </div>
      <div className="mt-3 grid gap-x-10 gap-y-3 @3xl:grid-cols-2">
        <div className="min-w-0">
          <p className="text-muted text-sm">{own_words ? "Your version" : "We suggest"}</p>
          <p className="mt-1 leading-relaxed break-words whitespace-pre-wrap">
            {own_words ?? statement}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-muted text-sm">
            {own_words ? "What we suggested first" : "What this means for you"}
          </p>
          <p className="mt-1 leading-relaxed break-words">{own_words ? statement : means}</p>
        </div>
      </div>
      <Decide project={project} id={id} status={status} text={own_words ?? statement} />
    </li>
  );
}

/** What we suggest beyond the client's answers. Nothing here enters the document by itself. */
export async function SuggestionScreen({
  project,
  user,
}: {
  project: { id: string; name: string | null };
  user: User;
}) {
  const home = `/projects/${project.id}`;
  const interview = await getInterview(user.supabase, project.id);
  if (!interview) redirect(home);
  // The interview was read as this person, so the project is theirs.
  const { approval } = await getReview(project.id, interview);
  // Suggestions follow from approved lines, so the first approval comes first.
  if (!approval) redirect(interview.state === "review" ? `${home}/review` : home);
  if ((await missingParts(approval.id)).length > 0)
    return <PreparingSuggestions project={project.id} />;

  const suggestions = await getSuggestions(user.supabase, project.id);
  const sections = sectionsFor(interview.rules.type);
  const groups = suggestionParts
    .map((part) => ({
      ...part,
      entries: suggestions.filter(({ section }) =>
        sections.some(({ key, suggest }) => key === section && suggest?.part === part.key),
      ),
    }))
    .filter(({ entries }) => entries.length > 0);
  const waiting = suggestions.some(({ status }) => status === "waiting");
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
        <h1 className="mt-3 text-3xl leading-tight sm:text-5xl">What we’d suggest</h1>
        <p className="mt-4 max-w-prose text-lg leading-relaxed">
          {groups.length > 0
            ? "Some decisions are hard to make if you’ve never built software. Here is what we would choose for you, and what each choice means. You decide what goes into your document."
            : "We have nothing to add to what you told us."}
        </p>
        <div className="mt-10 grid gap-14">
          {groups.map(({ key, title, text, entries }) => {
            const open = entries.filter(({ status }) => status === "waiting");
            return (
              <section
                key={key}
                aria-labelledby={`group-${key}`}
                className="border-pine @container border-t-2 pt-5"
              >
                <h2
                  id={`group-${key}`}
                  tabIndex={-1}
                  className="scroll-mt-6 text-2xl outline-none @3xl:text-3xl"
                >
                  {title}
                </h2>
                <p className="mt-2 mb-5 max-w-prose leading-relaxed">{text}</p>
                <ul>
                  {entries.map((one) => (
                    <Entry key={one.id} project={project.id} one={one} />
                  ))}
                </ul>
                {open.length > 1 ? (
                  <AcceptGroup
                    project={project.id}
                    group={key}
                    title={title}
                    waiting={open.map(({ id }) => id)}
                  />
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
      <aside
        aria-labelledby="decisions"
        className="bg-mist px-5 py-8 sm:px-8 lg:px-12 xl:px-8 2xl:px-12"
      >
        <div className="max-w-xl xl:sticky xl:top-8 xl:max-h-[calc(100dvh-4rem)] xl:overflow-y-auto xl:p-1">
          <h2 id="decisions" className="text-2xl">
            {waiting ? "Your decisions" : "All decided"}
          </h2>
          <ul className="mt-3">
            {groups.map(({ key, title, entries }) => {
              const done = entries.every(({ status }) => status !== "waiting");
              return (
                <li key={key}>
                  <a
                    href={`#group-${key}`}
                    className="flex min-h-11 items-center gap-3 py-1.5 underline-offset-4 hover:underline"
                  >
                    <span
                      aria-hidden
                      className={`border-pine flex size-5 shrink-0 items-center justify-center rounded-sm border-2 ${done ? "bg-pine text-white" : "bg-white"}`}
                    >
                      {done ? <Check className="size-4" strokeWidth={3} /> : null}
                    </span>
                    {title}
                    <span className="sr-only">{done ? "(decided)" : "(waiting for you)"}</span>
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="border-rule mt-5 border-t pt-5 leading-relaxed">
            {waiting
              ? "Anything you don’t decide goes into your document as an open question. Whatever you include is marked as our suggestion."
              : "You can still change your mind here until you’re happy with the document."}
          </p>
          <ButtonLink
            href={`${home}/document`}
            variant={waiting ? "secondary" : "primary"}
            className="mt-4 min-h-13 w-full px-8 text-base"
          >
            Read your document
          </ButtonLink>
        </div>
      </aside>
    </div>
  );
}
