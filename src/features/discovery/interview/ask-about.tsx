"use client";

import { CircleHelp } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { explain } from "./actions";
import { ASK_MAX } from "./limits";

const QUICK = ["Say it more simply", "Give me an example", "Why do you need this?"];

const problems: Record<string, string> = {
  limited:
    "We can’t explain more in this project. If it stays unclear, choose “I’m not sure” and it goes on the list to settle later.",
  signed_out: "You’ve been signed out. Sign in again to ask about this question.",
  failed:
    "We can’t explain it right now. Try again, or choose “I’m not sure” and it goes on the list to settle later.",
};

/**
 * Lets the client ask what a question means before answering it. It sits inside the
 * answer form, so it must never submit that form or touch what is typed there.
 */
export function AskAbout({ project, question }: { project: string; question: string }) {
  const [open, setOpen] = useState(false);
  const [talk, setTalk] = useState<{ ask: string; answer: string }[]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) button.current?.focus();
    wasOpen.current = open;
  }, [open]);

  function send(text: string) {
    const ask = text.trim();
    if (!ask || asking) {
      if (!ask) input.current?.focus();
      return;
    }
    setAsking(ask);
    setProblem(null);
    startTransition(async () => {
      const reply = await explain(project, { question, ask, earlier: talk.slice(-3) }).catch(
        () => ({ status: "failed" }) as const,
      );
      startTransition(() => {
        setAsking(null);
        if (reply.status !== "ok") return setProblem(problems[reply.status]!);
        setTalk((before) => [...before, { ask, answer: reply.answer }]);
        if (input.current?.value.trim() === ask) input.current.value = "";
      });
    });
  }

  if (!open)
    return (
      <Button ref={button} variant="quiet" className="mt-2 -ml-5" onClick={() => setOpen(true)}>
        <CircleHelp aria-hidden className="size-5" />
        Ask about this question
      </Button>
    );
  return (
    <section
      aria-label="Ask about this question"
      className="bg-mist mt-5 max-w-3xl rounded-md px-5 py-5"
    >
      <div aria-live="polite" className="grid gap-4">
        {talk.map(({ ask, answer }, index) => (
          <div key={index}>
            <p className="text-muted text-sm break-words">You asked: {ask}</p>
            <p className="mt-1 leading-relaxed break-words whitespace-pre-wrap">{answer}</p>
          </div>
        ))}
        {asking ? (
          <div>
            <p className="text-muted text-sm break-words">You asked: {asking}</p>
            <p className="mt-1 flex items-center gap-2">
              <span aria-hidden className="spinner" /> Explaining…
            </p>
          </div>
        ) : null}
      </div>
      <p role="alert" className="text-danger font-medium not-empty:mt-3">
        {problem}
      </p>
      <label
        htmlFor="ask-about"
        className={`block font-semibold ${talk.length > 0 || asking ? "mt-5" : ""}`}
      >
        What isn’t clear?
      </label>
      <p id="ask-about-hint" className="text-muted mt-0.5 text-sm">
        Ask anything about this question. It isn’t saved as your answer.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          id="ask-about"
          ref={input}
          maxLength={ASK_MAX}
          autoComplete="off"
          aria-describedby="ask-about-hint"
          className="min-w-0 flex-1 basis-56"
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            // Enter would send the answer form around it.
            event.preventDefault();
            send(event.currentTarget.value);
          }}
        />
        <Button pending={asking !== null} onClick={() => send(input.current!.value)}>
          Ask
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {QUICK.map((text) => (
          <Button key={text} variant="secondary" onClick={() => send(text)}>
            {text}
          </Button>
        ))}
        <Button variant="quiet" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
    </section>
  );
}
