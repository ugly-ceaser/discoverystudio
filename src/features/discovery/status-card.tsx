import { SubmitButton } from "@/components/ui/submit-button";
import { ButtonLink } from "@/components/ui/button";
import { beginDiscovery } from "./actions";
import { canAnswerMore, topicProgress } from "./engine";
import type { Discovery } from "./queries";
import { TopicProgress } from "./topic-progress";

/** Where discovery stands, with the one thing to do next. */
export function DiscoveryStatus({
  project,
  discovery,
}: {
  project: string;
  discovery: Discovery | null;
}) {
  const state = discovery?.session.state;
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
      action:
        discovery && canAnswerMore(discovery.session, discovery.questions)
          ? begin("Answer more questions", "secondary")
          : null,
    },
  }[(state ?? "new") as "new" | "in_progress" | "paused" | "review"];

  return (
    <section className="bg-mist rounded-md px-6 py-8 sm:px-8">
      {discovery ? (
        <div className="mb-6 max-w-md">
          <TopicProgress topics={topicProgress(discovery.session, discovery.questions)} />
        </div>
      ) : null}
      <h2 className="text-2xl">{content.title}</h2>
      <p className="mt-2 max-w-prose leading-relaxed">{content.text}</p>
      {content.action ? <div className="mt-6">{content.action}</div> : null}
    </section>
  );
}
