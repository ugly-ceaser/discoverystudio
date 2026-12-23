import type { ReactNode } from "react";
import { AnswerArt, EnvelopeArt, PrioritiesArt, ScreenArt } from "@/components/brand/art";
import { Logo } from "@/components/brand/logo";
import { SubmitButton } from "@/components/ui/submit-button";
import { DawnCanvas } from "@/features/landing/dawn-canvas";
import { cn } from "@/lib/utils";
import { topicGroups } from "./topics";

const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-10";

const art = [AnswerArt, ScreenArt, PrioritiesArt];
const groups = topicGroups.map((group, index) => ({ ...group, Art: art[index]! }));

/** Opens a private link. New clients also see what discovery covers. `fields` are the hidden inputs `action` needs. */
export function DiscoveryWelcome({
  returning,
  action,
  fields,
}: {
  returning: boolean;
  action: (form: FormData) => Promise<void>;
  fields: ReactNode;
}) {
  return (
    <main className="three-colors">
      <form action={action}>
        {/* One form around the page, so both buttons show when it is working. */}
        {fields}
        <section className={cn("dawn relative isolate overflow-hidden", returning && "min-h-svh")}>
          <DawnCanvas />
          <div className={`${wrap} on-pine py-6`}>
            <Logo reversed />
          </div>
          <div className={`${wrap} pt-14 pb-28 sm:pt-20 sm:pb-32`}>
            <div data-sky className="focus-in max-w-3xl text-white">
              <h1 className="text-[clamp(2.5rem,11vw,3.75rem)] leading-[1.06] tracking-[-0.04em] text-white sm:text-7xl">
                {returning ? "Welcome back" : "Let’s get your idea clear"}
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed sm:text-xl">
                {returning
                  ? "Your project is saved. Carry on from the step where you stopped."
                  : "We’ll ask one question at a time, in plain language. Answer in your own words, and skip anything you don’t know yet."}
              </p>
              <SubmitButton
                pendingLabel="Opening your project…"
                variant="secondary"
                className="mt-10 min-h-14 w-full border-white px-10 text-lg sm:w-auto"
              >
                Continue
              </SubmitButton>
            </div>
            {returning ? (
              <div data-sun className="mx-auto mt-24 w-56 sm:w-64">
                <EnvelopeArt badge="tick" />
              </div>
            ) : (
              <div data-sun aria-hidden className="mt-28 h-4 sm:mt-32" />
            )}
          </div>
        </section>

        {!returning && (
          <>
            <section className={`${wrap} pt-12 pb-20 sm:pt-16 sm:pb-28`}>
              <h2 className="max-w-3xl text-4xl leading-tight sm:text-5xl">
                What we’ll cover, and what we hope to find
              </h2>
              {groups.map((group) => (
                <section
                  key={group.title}
                  className="border-pine mt-14 border-t-2 pt-6 sm:mt-20 lg:grid lg:grid-cols-[1fr_2.6fr] lg:gap-12"
                >
                  <div className="flex items-center gap-5 lg:sticky lg:top-8 lg:block lg:self-start">
                    <group.Art className="size-20 shrink-0 lg:size-36" />
                    <h3 className="text-2xl lg:mt-5">{group.title}</h3>
                  </div>
                  <ul className="divide-pine/20 mt-8 divide-y lg:mt-0">
                    {group.topics.map((topic) => (
                      <li
                        key={topic.key}
                        className="grid gap-x-10 gap-y-3 py-8 first:pt-2 last:pb-0 sm:grid-cols-2 lg:first:pt-0"
                      >
                        <div>
                          <h4 className="text-2xl leading-snug font-bold tracking-tight text-balance">
                            {topic.title}
                          </h4>
                          <p className="mt-1">{topic.question}</p>
                        </div>
                        <p className="text-lg leading-relaxed">
                          <strong className="block text-base">What we hope to find</strong>
                          {topic.find}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </section>

            <section className="daylight">
              <div className={`${wrap} pt-16 pb-20 sm:pt-24 sm:pb-28`}>
                <h2 className="max-w-3xl text-4xl leading-tight sm:text-5xl">
                  It all becomes one document you approve
                </h2>
                <p className="mt-5 max-w-xl text-lg leading-relaxed">
                  We turn your answers into requirements and show each one beside your own words.
                  Nothing is confirmed until you say so.
                </p>
                <SubmitButton
                  pendingLabel="Opening your project…"
                  className="mt-10 min-h-14 w-full px-10 text-lg sm:w-auto"
                >
                  Continue
                </SubmitButton>
              </div>
            </section>
          </>
        )}
      </form>
    </main>
  );
}
