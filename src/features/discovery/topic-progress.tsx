import { cn } from "@/lib/utils";
import type { TopicState } from "./engine";

const words: Record<TopicState, string> = {
  done: "done",
  current: "you are here",
  skipped: "skipped",
  waiting: "still to come",
};

export type Topic = { key: string; title: string; state: TopicState };

/** Progress by topic. Never a count of questions, which only puts people off. */
export function TopicProgress({ topics }: { topics: Topic[] }) {
  // A few parts have room for their names. Twelve topics do not.
  const named = topics.length <= 4;
  return (
    <ol aria-label="Topics" className="flex gap-1.5">
      {topics.map(({ key, title, state }) => (
        <li key={key} className="flex-1" aria-current={state === "current" ? "step" : undefined}>
          <span
            className={cn(
              "block h-2 rounded-sm border transition-colors",
              state === "done" && "bg-pine border-pine",
              state === "current" && "bg-highlight border-pine",
              state === "skipped" && "border-control border-dashed",
              state === "waiting" && "border-rule bg-white",
            )}
          />
          {named ? (
            <span
              aria-hidden
              className={cn(
                "mt-1.5 hidden text-sm leading-tight sm:block",
                state === "current" ? "text-pine font-semibold" : "text-muted",
              )}
            >
              {title}
            </span>
          ) : null}
          <span className="sr-only">
            {title}: {words[state]}
          </span>
        </li>
      ))}
    </ol>
  );
}
