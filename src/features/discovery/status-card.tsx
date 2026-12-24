import { SubmitButton } from "@/components/ui/submit-button";
import { ButtonLink } from "@/components/ui/button";
import { beginDiscovery } from "./actions";
import { ReadingIdea } from "./interview/reading-idea";
import { TopicProgress, type Topic } from "./topic-progress";

/** Where discovery stands, with the one thing to do next. */
export function DiscoveryStatus({
  project,
  state,
  topics = [],
  canAnswerMore = false,
  idea,
}: {
  project: string;
  /** Null before discovery starts. */
  state: string | null;
  topics?: Topic[];
  canAnswerMore?: boolean;
  /** The client's own words, shown while the first question is written from them. */
  idea?: string;
}) {
  const begin = (label: string, variant?: "secondary") => (
    <form action={beginDiscovery}>
      <input type="hidden" name="project" value={project} />
      <SubmitButton
        variant={variant}
        pendingLabel="Opening…"
        className="min-h-13 w-full px-8 text-base sm:w-auto"
      >
        {label}
      </SubmitButton>
      {idea ? <ReadingIdea idea={idea} /> : null}
    </form>
  );

  const content = {
    new: {
      title: "Ready for your first question",
      text: "We’ll ask one question at a time. Each answer is saved, so you can stop whenever you like.",
      action: begin("Start discovery"),
    },
    in_progress: {
      title: "Discovery is under way",
      text: "Your answers are saved. Carry on from the question where you stopped.",
      action: (
        <ButtonLink
          href={`/projects/${project}/discovery`}
          className="min-h-13 w-full px-8 text-base sm:w-auto"
        >
          Continue discovery
        </ButtonLink>
      ),
    },
    paused: {
      title: "Discovery is paused",
      text: "Your answers are saved. Carry on from the question where you stopped.",
      action: begin("Continue discovery"),
    },
    review: {
      title: "Your answers are in",
      text: "Next, we turn them into requirements for you to approve. That part isn’t ready yet. Until then, you can check your answers below.",
      action: canAnswerMore ? begin("Answer more questions", "secondary") : null,
    },
  }[
    (state === "thinking" ? "in_progress" : (state ?? "new")) as
      "new" | "in_progress" | "paused" | "review"
  ];

  return (
    <section className="bg-mist rounded-md px-6 py-8 sm:px-8">
      {topics.length > 0 ? (
        <div className="mb-6 max-w-md">
          <TopicProgress topics={topics} />
        </div>
      ) : null}
      <h2 className="text-2xl">{content.title}</h2>
      <p className="mt-2 max-w-prose leading-relaxed">{content.text}</p>
      {content.action ? <div className="mt-6">{content.action}</div> : null}
    </section>
  );
}
