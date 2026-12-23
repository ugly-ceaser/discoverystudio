"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { correctAnswer, type MoveResult } from "./actions";
import { MoveProblem } from "./move-problem";
import type { AskedQuestion } from "./queries";
import { ANSWER_MAX, answerField } from "./schema";

/** One question with its answer, which can be changed. */
export function AnswerEditor({ project, question }: { project: string; question: AskedQuestion }) {
  const router = useRouter();
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(false);
  const key = useRef<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<MoveResult | null>(null);
  const [pending, startTransition] = useTransition();
  const { answer } = question;

  // Focus follows the switch between reading and editing.
  useEffect(() => {
    if (editing) field.current?.querySelector<HTMLElement>("textarea, select")?.focus();
    else if (wasEditing.current) opener.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const checked = answerField.safeParse(
      String(new FormData(event.currentTarget).get("answer") ?? ""),
    );
    if (!checked.success) {
      return setResult({ status: "invalid", error: "Write an answer before saving." });
    }
    if (checked.data === answer?.text) return setEditing(false);
    key.current ??= crypto.randomUUID();
    const input = {
      question: question.id,
      replaces: answer?.id ?? null,
      text: checked.data,
      key: key.current,
    };
    setResult(null);
    startTransition(async () => {
      const next = await correctAnswer(project, input).catch(() => ({ status: "failed" }) as const);
      startTransition(() => {
        if (next.status === "ok") return setEditing(false);
        setResult(next);
        if (next.status === "stale") router.refresh();
      });
    });
  }

  return (
    <div className="py-5">
      <h4 id={id} className="text-pine font-semibold">
        {question.text}
      </h4>
      {editing ? (
        <form onSubmit={submit} noValidate className="mt-3 max-w-2xl">
          <div ref={field} onChange={() => (key.current = null)}>
            {question.options ? (
              <Select name="answer" aria-labelledby={id} defaultValue={answer?.text ?? ""}>
                <option value="" disabled>
                  Choose the closest answer
                </option>
                {question.options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </Select>
            ) : (
              <Textarea
                name="answer"
                aria-labelledby={id}
                defaultValue={answer?.text}
                maxLength={ANSWER_MAX}
                className="field-sizing-content max-h-[60svh]"
              />
            )}
          </div>
          <MoveProblem result={result} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" pending={pending}>
              {pending ? "Saving…" : "Save answer"}
            </Button>
            <Button
              variant="quiet"
              onClick={() => {
                setResult(null);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-1 flex flex-wrap items-start justify-between gap-x-6">
          <div className="max-w-2xl min-w-0 flex-1 basis-64 pt-1">
            {answer ? (
              <p className="leading-relaxed break-words whitespace-pre-wrap">{answer.text}</p>
            ) : (
              <p className="text-muted">Skipped</p>
            )}
            {question.corrected ? (
              <p className="text-muted mt-1 text-sm">Changed. Your earlier words are kept too.</p>
            ) : null}
          </div>
          <Button
            ref={opener}
            variant="quiet"
            aria-describedby={id}
            onClick={() => {
              key.current = null;
              setEditing(true);
            }}
          >
            {answer ? "Change" : "Answer"}
          </Button>
        </div>
      )}
    </div>
  );
}
