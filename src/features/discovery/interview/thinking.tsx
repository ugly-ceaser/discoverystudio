"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** What happens on the server, at about the time it usually happens. */
const STEPS = [
  { after: 0, text: "Reading your answer" },
  { after: 2_500, text: "Working out what to ask next" },
  { after: 5_500, text: "Making sure the question is clear" },
];
const SLOW_AFTER = 13_000;
const SHOWN = 280;

/** The start of an answer, in the short pieces a reader takes in one at a time. */
function phrases(text: string) {
  const start = text.trim();
  const shown = start.length > SHOWN ? `${start.slice(0, SHOWN).trimEnd()}…` : start;
  return shown.match(/[^.!?,;:\n]+[.!?,;:…\n]*\s*|\S+\s*/g) ?? [];
}
const at = (ms: number) => ({ "--at": `${ms}ms` }) as CSSProperties;

/**
 * Shown while AI reads an answer. The highlighter goes over the client's own words,
 * because yellow always means "the client said this". Suggestions they chose get a tick.
 */
export function Thinking({
  answer,
  takeFocus = false,
  reading = "Reading your answer",
  as: Heading = "h1",
}: {
  /** Leave it out when there are no words to read, such as after a skip. */
  answer?: { text: string; chosen: string[] };
  /** For when this replaces the button that was just pressed. */
  takeFocus?: boolean;
  reading?: string;
  as?: "h1" | "h3";
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const first = answer && answer.text.trim().length + answer.chosen.length > 0 ? 0 : 1;
  const [step, setStep] = useState(first);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (takeFocus) title.current?.focus();
    const timers = STEPS.flatMap(({ after }, index) =>
      index > first ? [setTimeout(() => setStep(index), after)] : [],
    );
    timers.push(setTimeout(() => setSlow(true), SLOW_AFTER));
    return () => timers.forEach(clearTimeout);
  }, [takeFocus, first]);

  const words = answer ? phrases(answer.text) : [];
  const chosen = answer?.chosen ?? [];
  const reads = words.length + chosen.length > 0;
  const pace = Math.min(550, 2_800 / Math.max(words.length + chosen.length, 1));
  const steps = STEPS.map(({ text }, index) => (index === 0 ? reading : text)).slice(first);
  const text = steps[step - first]!;
  return (
    <div>
      <Heading
        ref={title}
        tabIndex={-1}
        className={cn(
          "leading-tight outline-none",
          Heading === "h1" ? "text-2xl sm:text-3xl" : "text-2xl",
        )}
      >
        <span key={text} className="question-in inline-block">
          {text}
        </span>
      </Heading>
      {/* The heading itself is read out when it takes focus. */}
      <p role="status" className="sr-only">
        {slow
          ? "This is taking a little longer than usual. Your answer is saved."
          : takeFocus && step === first
            ? null
            : text}
      </p>
      {/* What is done, what is happening and what comes after it. */}
      <ol aria-hidden className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
        {steps.map((name, index) => {
          const state = index + first < step ? "done" : index + first === step ? "now" : "later";
          return (
            <li
              key={name}
              className={cn(
                "flex items-center gap-2 text-sm",
                state === "later" ? "text-muted" : "text-pine font-semibold",
              )}
            >
              {state === "now" ? (
                <span className="spinner" />
              ) : (
                <svg viewBox="0 0 16 16" className="size-4">
                  {state === "done" ? (
                    <path d="m2 8.5 4 4L14 4" fill="none" stroke="currentColor" strokeWidth="2.5" />
                  ) : (
                    <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" />
                  )}
                </svg>
              )}
              {name}
            </li>
          );
        })}
      </ol>
      {slow ? (
        <p className="text-muted mt-3">
          This is taking a little longer than usual. Your answer is saved.
        </p>
      ) : null}
      {reads ? (
        <div className="mt-6 max-w-prose text-lg leading-relaxed">
          {chosen.length > 0 ? (
            <ul className="mb-3 grid gap-1.5">
              {chosen.map((label, index) => (
                <li key={label} className="flex items-start gap-2.5">
                  <svg viewBox="0 0 16 16" aria-hidden className="text-pine mt-1.5 size-4 shrink-0">
                    <path
                      d="m2 8.5 4 4L14 4"
                      pathLength={1}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      className="tick-in"
                      style={{ animationDelay: `${index * pace}ms` }}
                    />
                  </svg>
                  <span className="min-w-0 break-words">{label}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {words.length > 0 ? (
            <p className="break-words whitespace-pre-wrap">
              {words.map((phrase, index) => (
                <mark key={index} className="marker" style={at((chosen.length + index) * pace)}>
                  {phrase}
                </mark>
              ))}
            </p>
          ) : null}
        </div>
      ) : null}
      {/* The next question, still being written. */}
      <div aria-hidden className="border-rule mt-8 border-t pt-7">
        <div className="grid max-w-xl gap-3">
          {["h-7 w-11/12", "h-7 w-3/5", "mt-1 h-3.5 w-4/5"].map((size, index) => (
            <div
              key={size}
              className={`draft-line bg-rule rounded-sm ${size}`}
              style={at(index * 220)}
            />
          ))}
        </div>
        <div className="mt-7 grid gap-2 @3xl:grid-cols-2 @3xl:gap-3">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="border-rule flex min-h-15 items-center gap-3 rounded-md border px-4"
            >
              <span className="border-rule size-5 shrink-0 rounded-sm border-2" />
              <span
                className="draft-line bg-rule h-3 w-3/5 rounded-sm"
                style={at(660 + index * 180)}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
