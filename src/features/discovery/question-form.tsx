"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { moveOn, type MoveResult } from "./actions";
import { readDraft, saveDraft } from "./drafts";
import { MoveProblem } from "./move-problem";
import type { AskedQuestion } from "./queries";
import { ANSWER_MAX, answerField, type Move } from "./schema";

type Action = Move["action"];

export function QuestionForm({
  project,
  version,
  question,
}: {
  project: string;
  version: number;
  question: Pick<AskedQuestion, "id" | "text" | "hint" | "options">;
}) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const shown = useRef(question.id);
  // One key for each answer, so a retry after a lost reply cannot save it twice.
  const key = useRef<string | null>(null);
  const [result, setResult] = useState<MoveResult | null>(null);
  const [working, setWorking] = useState<Action | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [pending, startTransition] = useTransition();
  const busy = (action: Action) => pending && working === action;
  const invalid = result?.status === "invalid" || undefined;

  // The next question replaces this one in place, so tell screen readers.
  useEffect(() => {
    if (input.current && !input.current.value) input.current.value = readDraft(question.id);
    key.current = null;
    if (shown.current !== question.id) heading.current?.focus();
    shown.current = question.id;
  }, [question.id]);

  function send(move: Move) {
    if (pending) return;
    setResult(null);
    setWorking(move.action);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await moveOn(project, move).catch(() => ({ status: "failed" }) as const);
      startTransition(() => {
        setFinishing(false);
        if (next.status !== "ok") {
          setResult(next);
          if (next.status === "stale") router.refresh();
          return;
        }
        if (move.action === "answer") saveDraft(question.id, "");
        if (move.action === "pause" || move.action === "finish")
          router.push(`/projects/${project}`);
      });
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("answer") ?? "");
    const checked = answerField.safeParse(text);
    if (!checked.success) {
      const error = question.options
        ? "Choose the closest answer, or skip this question."
        : checked.error.issues[0]!.message;
      setResult({ status: "invalid", error });
      form.current?.querySelector<HTMLElement>("textarea, input")?.focus();
      return;
    }
    key.current ??= crypto.randomUUID();
    send({
      action: "answer",
      version,
      question: question.id,
      text: checked.data,
      key: key.current,
    });
  }

  return (
    <>
      <form ref={form} onSubmit={submit} noValidate>
        <h1
          ref={heading}
          id="question"
          tabIndex={-1}
          className="text-3xl leading-tight outline-none sm:text-4xl"
        >
          {question.text}
        </h1>
        {question.hint ? (
          <p id="question-hint" className="text-muted mt-3 text-lg">
            {question.hint}
          </p>
        ) : null}

        <div key={question.id} className="mt-7">
          {question.options ? (
            <div role="radiogroup" aria-labelledby="question" className="grid gap-2">
              {question.options.map((option) => (
                <label
                  key={option}
                  className="border-control has-checked:border-pine has-checked:bg-mist hover:bg-mist flex min-h-13 cursor-pointer items-center gap-3 rounded-md border px-4"
                >
                  <input
                    type="radio"
                    name="answer"
                    value={option}
                    className="accent-pine size-5 shrink-0"
                  />
                  {option}
                </label>
              ))}
            </div>
          ) : (
            <Textarea
              ref={input}
              name="answer"
              aria-labelledby="question"
              aria-describedby={question.hint ? "question-hint" : undefined}
              aria-invalid={invalid}
              maxLength={ANSWER_MAX}
              onChange={(event) => {
                key.current = null;
                saveDraft(question.id, event.target.value);
              }}
              className="field-sizing-content max-h-[60svh] min-h-40 p-4 text-lg"
            />
          )}
        </div>
        <MoveProblem result={result} />

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button type="submit" pending={busy("answer")} className="min-h-13 px-8 text-base">
            {busy("answer") ? "Saving…" : "Save and continue"}
          </Button>
          <Button
            variant="quiet"
            pending={busy("skip")}
            onClick={() => send({ action: "skip", version, question: question.id })}
            className="min-h-13"
          >
            {busy("skip") ? "Skipping…" : "Skip this question"}
          </Button>
        </div>
      </form>

      <div className="border-rule mt-12 flex flex-wrap gap-x-2 gap-y-1 border-t pt-4">
        <Button
          variant="quiet"
          pending={busy("pause")}
          onClick={() => send({ action: "pause", version })}
        >
          {busy("pause") ? "Pausing…" : "Pause and leave"}
        </Button>
        <Button
          variant="quiet"
          pending={busy("skip_topic")}
          onClick={() => send({ action: "skip_topic", version, question: question.id })}
        >
          {busy("skip_topic") ? "Skipping…" : "Skip this topic"}
        </Button>
        <Button variant="quiet" onClick={() => setFinishing(true)}>
          Finish now
        </Button>
      </div>

      <Modal
        open={finishing}
        onClose={() => setFinishing(false)}
        title="Finish discovery now?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFinishing(false)}>
              Keep answering
            </Button>
            <Button pending={busy("finish")} onClick={() => send({ action: "finish", version })}>
              {busy("finish") ? "Finishing…" : "Finish now"}
            </Button>
          </>
        }
      >
        <p>
          Your answers so far are saved. Anything we haven’t asked stays open, and you can come back
          to answer more.
        </p>
      </Modal>
    </>
  );
}
