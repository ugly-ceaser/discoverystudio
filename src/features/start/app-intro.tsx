import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";

const bubble = "M12 8h44a38 38 0 0 1 0 76H44L26 102V84H12z";
const page = "M18 6h64v92H18z";

/** Drawn from the two shapes in the logo: the speech bubble and the highlight. */
const steps: { title: string; detail: string; art: ReactNode }[] = [
  {
    title: "Say it your way",
    detail:
      "We ask one simple question at a time. Answer in your own words. You don’t need technical ones.",
    art: (
      <>
        <path className="fill-pine" d={bubble} />
        <path className="fill-white" d="M26 30h40v7H26z" />
        <path className="grow-on-scroll fill-highlight" d="M26 47h46v12H26z" />
      </>
    ),
  },
  {
    title: "Check every requirement",
    detail:
      "Each one sits beside the words it came from. Change it, reject it or approve it. You decide.",
    art: (
      <>
        <path className="fill-pine" d={page} />
        <path className="grow-on-scroll fill-highlight" d="M30 24h40v12H30z" />
        <path className="fill-white" d="M30 46h40v6H30zM30 60h28v6H30z" />
        <circle className="fill-highlight" cx="82" cy="84" r="17" />
        <path
          className="tick-on-scroll stroke-pine"
          d="m73.5 84.5 6 6 11-12"
          pathLength="1"
          fill="none"
          strokeWidth="5"
        />
      </>
    ),
  },
  {
    title: "Get your PRD by email",
    detail:
      "Your product requirements document arrives as a PDF, ready to share with the people who will build it.",
    art: (
      <>
        <g className="rise-on-scroll">
          <path className="fill-white" d="M26 10h56v66H26z" />
          <path className="fill-pine" d="M36 35h24v6H36z" />
          <path className="fill-highlight" d="M36 20h36v9H36z" />
        </g>
        <path className="fill-pine" d="M8 46l46 30 46-30v54H8z" />
      </>
    ),
  },
];

/** For people who reach sign-in before they know what the app does. */
export function AppIntro() {
  return (
    <section className="daylight">
      <div className="mx-auto w-full max-w-6xl px-5 pt-20 pb-20 sm:px-10 sm:pt-28 sm:pb-28">
        <h2 className="max-w-3xl text-4xl leading-tight sm:text-5xl">
          New here? Get the product in your head written down
        </h2>
        <ol className="mt-14 grid gap-12 sm:mt-20 md:grid-cols-3 md:gap-10">
          {steps.map((step) => (
            <li key={step.title}>
              <svg viewBox="0 0 108 108" aria-hidden className="size-28">
                {step.art}
              </svg>
              <h3 className="mt-6 text-2xl leading-snug">{step.title}</h3>
              <p className="mt-2 text-lg leading-relaxed">{step.detail}</p>
            </li>
          ))}
        </ol>
        <div className="mt-16 flex flex-col items-start gap-x-10 gap-y-6 sm:mt-24 md:flex-row md:items-center">
          <ButtonLink href="/#idea" className="min-h-14 w-full px-10 text-lg sm:w-auto">
            Start with your idea
          </ButtonLink>
          <p className="text-lg leading-relaxed">
            <strong className="block text-2xl tracking-tight">$8 for each PRD</strong>
            You pay after you’ve approved your requirements.
          </p>
        </div>
      </div>
    </section>
  );
}
