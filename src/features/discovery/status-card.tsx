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
  reviewable = false,
  documented = false,
  idea,
}: {
  project: string;
  /** Null before discovery starts. */
  state: string | null;
  topics?: Topic[];
  canAnswerMore?: boolean;
  /** False for sessions with the old questions, which have no review. */
  reviewable?: boolean;
  /** Whether the client approved a document before. */
  documented?: boolean;
  /** The client's own words, shown while the first question is written from them. */
  idea?: string;
}) {
  const begin = (label: string, variant?: "secondary") => (
    <form action={beginDiscovery}>
      <input type="hidden" name="project" value={project} />
      <SubmitButton
        variant={variant}
        pendingLabel="Opening…"
        className="min-h-13 w-full px-8 text-base"
      >
        {label}
      </SubmitButton>
      {idea ? <ReadingIdea idea={idea} /> : null}
    </form>
  );

  const toReview = (label: string, variant?: "secondary") => (
    <ButtonLink
      href={`/projects/${project}/review`}
      variant={variant}
      className="min-h-13 w-full px-8 text-base"
    >
      {label}
    </ButtonLink>
  );

  const content = {
    new: {
      title: "Ready for your first question",
      text: "It takes about 15 minutes, and most answers are a tap or a sentence. Each one is saved, so you can stop whenever you like.",
      action: begin("Start discovery"),
    },
    in_progress: {
      title: "Discovery is under way",
      text: "Your answers are saved. Carry on from the question where you stopped.",
      action: (
        <ButtonLink
          href={`/projects/${project}/discovery`}
          className="min-h-13 w-full px-8 text-base"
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
      text: reviewable
        ? "Next, check what we understood. Change what isn’t right, then approve it."
        : "Next, we turn them into requirements for you to approve. That part isn’t ready yet. Until then, you can still change your answers.",
      action:
        reviewable || canAnswerMore ? (
          <div className="grid gap-3">
            {reviewable ? toReview("Check what we understood") : null}
            {canAnswerMore ? begin("Answer more questions", "secondary") : null}
          </div>
        ) : null,
    },
    approved: {
      title: documented ? "You have an approved document" : "You approved what we understood",
      text: documented
        ? "Read it, or see whether anything changed since you approved it."
        : "Next, decide on what we suggest. Then read your product document as a whole and approve it.",
      action: (
        <div className="grid gap-3">
          {documented ? null : (
            <ButtonLink
              href={`/projects/${project}/suggestions`}
              className="min-h-13 w-full px-8 text-base"
            >
              See our suggestions
            </ButtonLink>
          )}
          <ButtonLink
            href={`/projects/${project}/document`}
            variant={documented ? "primary" : "secondary"}
            className="min-h-13 w-full px-8 text-base"
          >
            Read your document
          </ButtonLink>
          {toReview("See what you approved", "secondary")}
        </div>
      ),
    },
  }[
    (state === "thinking" ? "in_progress" : (state ?? "new")) as
      "new" | "in_progress" | "paused" | "review" | "approved"
  ];

  // Once every question is behind them, the topics no longer say anything.
  const underway = ["in_progress", "thinking", "paused"].includes(state ?? "");
  return (
    <section>
      {underway && topics.length > 0 ? (
        <div className="mb-6">
          <TopicProgress topics={topics} />
        </div>
      ) : null}
      <h2 className="text-xl">{content.title}</h2>
      <p className="mt-2 leading-relaxed">{content.text}</p>
      {content.action ? <div className="mt-5">{content.action}</div> : null}
    </section>
  );
}
