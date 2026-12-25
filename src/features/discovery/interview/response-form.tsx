"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import type { MoveResult } from "../actions";
import { readDraft, saveDraft } from "../drafts";
import { MoveProblem } from "../move-problem";
import { ANSWER_MAX } from "../schema";
import { respond, revise, steer } from "./actions";
import { AskAbout } from "./ask-about";
import type { ResponseKind } from "./engine";
import type { InterviewQuestion } from "./queries";
import { Thinking } from "./thinking";

type Draft = { text: string; chosen: string[] };
/** A quick reply should not flash another screen. */
const THINKING_AFTER_MS = 400;

function loadDraft(question: string): Draft | null {
  try {
    const draft = JSON.parse(readDraft(question)) as Draft;
    return typeof draft.text === "string" && Array.isArray(draft.chosen) ? draft : null;
  } catch {
    return null;
  }
}

/**
 * One question. With `version` it is the open question. Without it, the client has
 * gone back to change an earlier response, and `back` is where they came from.
 */
export function ResponseForm({
  project,
  question,
  version,
  back,
}: {
  project: string;
  question: Pick<
    InterviewQuestion,
    "id" | "text" | "why" | "suggestions" | "details" | "multiple" | "response"
  >;
  version?: number;
  back?: string;
}) {
  const router = useRouter();
  const editing = version === undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const shown = useRef(question.id);
  // One key for each response, so a retry after a lost reply cannot save it twice.
  const key = useRef<string | null>(null);
  const [result, setResult] = useState<MoveResult | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [pending, startTransition] = useTransition();
  // The answer AI is working on, once that takes more than a moment.
  const [reading, setReading] = useState<(Draft & { question: string }) | null>(null);
  const thinking = pending && reading?.question === question.id ? reading : null;
  const submit = useRef<HTMLButtonElement>(null);
  const busy = (name: string) => pending && working === name;
  const invalid = result?.status === "invalid" || undefined;

  const read = (): Draft => {
    const data = new FormData(form.current!);
    return { text: String(data.get("text") ?? ""), chosen: data.getAll("chosen").map(String) };
  };

  function keepDraft() {
    key.current = null;
    if (!editing) saveDraft(question.id, JSON.stringify(read()));
  }

  function clearChoice() {
    const fields = form.current!.querySelectorAll<HTMLInputElement>("[name=chosen]");
    for (const field of fields) field.checked = false;
    fields[0]?.focus();
    keepDraft();
  }

  // The next question replaces this one in place, so tell screen readers.
  useEffect(() => {
    key.current = null;
    const draft = editing ? null : loadDraft(question.id);
    if (draft) {
      for (const field of form.current!.querySelectorAll<HTMLInputElement>("[name=chosen]"))
        field.checked = draft.chosen.includes(field.value);
      form.current!.querySelector<HTMLTextAreaElement>("[name=text]")!.value = draft.text;
    }
    if (shown.current !== question.id) {
      // Back to the top, so the topic is in view with its question.
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
    shown.current = question.id;
  }, [question.id, editing]);

  // After a failure the form comes back, and so does the keyboard.
  const wasThinking = useRef<string | null>(null);
  useEffect(() => {
    if (!thinking && wasThinking.current === question.id) submit.current?.focus();
    wasThinking.current = thinking?.question ?? null;
  }, [thinking, question.id]);

  function send(name: string, save: () => Promise<MoveResult>, done?: () => void, answer?: Draft) {
    if (pending) return;
    const timer = answer
      ? setTimeout(() => setReading({ ...answer, question: question.id }), THINKING_AFTER_MS)
      : undefined;
    setResult(null);
    setWorking(name);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await save().catch(() => ({ status: "failed" }) as const);
      clearTimeout(timer);
      startTransition(() => {
        setFinishing(false);
        setReading(null);
        if (next.status === "ok") return done?.();
        setResult(next);
        if (next.status === "stale") router.refresh();
      });
    });
  }

  function reply(kind: ResponseKind, skipCategory = false) {
    const { text, chosen } = read();
    if (kind === "answered" && !text.trim() && chosen.length === 0) {
      setResult({
        status: "invalid",
        error: "Choose or write an answer, or use one of the other buttons.",
      });
      form.current?.querySelector<HTMLElement>("input, textarea")?.focus();
      return;
    }
    key.current ??= crypto.randomUUID();
    const response = {
      question: question.id,
      key: key.current,
      kind,
      // Skipping says nothing, so a half-written answer stays a draft.
      text: kind === "skipped" ? "" : text,
      chosen: kind === "answered" ? chosen : [],
    };
    const name = skipCategory ? "category" : kind;
    if (editing) {
      const replaces = question.response?.id ?? null;
      send(
        name,
        () => revise(project, { replaces, response }),
        () => router.push(back!),
      );
    } else {
      send(
        name,
        () => respond(project, { version, skipCategory, response }),
        () => kind !== "skipped" && saveDraft(question.id, ""),
        { text: response.text, chosen: response.chosen },
      );
    }
  }

  const leave = (action: "pause" | "finish") =>
    send(
      action,
      () => steer(project, { version, action }),
      () => router.push(`/projects/${project}`),
    );

  return (
    <>
      {thinking ? <Thinking answer={thinking} takeFocus /> : null}
      {/* Hidden, not removed, so nothing the client typed is lost if saving fails. */}
      <form
        ref={form}
        noValidate
        hidden={thinking !== null}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          reply("answered");
        }}
        onChange={keepDraft}
      >
        <h1
          key={`heading-${question.id}`}
          ref={heading}
          id="question"
          tabIndex={-1}
          className="question-in text-2xl leading-tight text-balance outline-none sm:text-3xl @3xl:text-4xl"
        >
          {question.text}
        </h1>
        {question.why ? (
          <p id="question-why" className="text-muted mt-3 max-w-prose text-lg">
            {question.why}
          </p>
        ) : null}
        <AskAbout key={`ask-${question.id}`} project={project} question={question.id} />

        <div key={question.id}>
          {question.suggestions.length > 0 ? (
            <fieldset
              className="group mt-7"
              aria-describedby={question.why ? "question-why" : undefined}
            >
              <legend className="mb-2 font-semibold">
                {question.multiple ? "Choose any that fit" : "Choose the closest one"}
              </legend>
              <div className="grid gap-2 @3xl:grid-cols-2 @3xl:gap-3">
                {question.suggestions.map((suggestion, index) => (
                  <label
                    key={suggestion}
                    className="border-control has-checked:border-pine has-checked:bg-mist hover:bg-mist flex min-h-13 cursor-pointer items-center gap-3 rounded-md border px-4 py-2"
                  >
                    <input
                      type={question.multiple ? "checkbox" : "radio"}
                      name="chosen"
                      value={suggestion}
                      defaultChecked={question.response?.chosen.includes(suggestion)}
                      aria-describedby={
                        question.details[index] ? `detail-${question.id}-${index}` : undefined
                      }
                      aria-labelledby={`label-${question.id}-${index}`}
                      className="accent-pine size-5 shrink-0"
                    />
                    <span className="min-w-0">
                      <span id={`label-${question.id}-${index}`} className="block">
                        {suggestion}
                      </span>
                      {question.details[index] ? (
                        <span
                          id={`detail-${question.id}-${index}`}
                          className="text-muted block text-sm"
                        >
                          {question.details[index]}
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))}
              </div>
              {question.multiple ? null : (
                // A radio button cannot be cleared by choosing it again.
                <Button
                  variant="quiet"
                  onClick={clearChoice}
                  className="mt-1 hidden group-has-checked:inline-flex"
                >
                  Clear my choice
                </Button>
              )}
            </fieldset>
          ) : null}
          <label htmlFor="response-text" className="mt-6 mb-2 block font-semibold">
            Something different, or more detail
          </label>
          <p id="response-hint" className="text-muted -mt-1.5 mb-2 text-sm">
            Our ideas are only a start. A few words of your own help most.
          </p>
          <Textarea
            id="response-text"
            name="text"
            aria-invalid={invalid}
            maxLength={ANSWER_MAX}
            defaultValue={question.response?.text}
            aria-describedby="response-hint"
            className="field-sizing-content max-h-[50svh] min-h-20 p-4 text-lg"
          />
        </div>
        <MoveProblem result={result} />

        {/* Going on is always within reach. On a phone only that, to leave room for the question. */}
        <div className="border-rule z-10 mt-5 bg-white max-sm:contents sm:sticky sm:bottom-0 sm:-mx-8 sm:flex sm:flex-wrap sm:items-center sm:gap-1 sm:border-t sm:px-8 sm:py-3 lg:-mx-12 lg:px-12 xl:-mx-10 xl:px-10 2xl:-mx-14 2xl:px-14">
          <div className="border-rule sticky bottom-0 z-10 -mx-5 mt-5 border-t bg-white px-5 py-3 sm:contents">
            <Button
              ref={submit}
              type="submit"
              pending={busy("answered")}
              className="min-h-13 w-full px-6 text-base sm:mr-1 sm:w-auto"
            >
              {busy("answered")
                ? editing
                  ? "Saving…"
                  : "Reading your answer…"
                : editing
                  ? "Save changes"
                  : "Save and continue"}
            </Button>
          </div>
          <div className="-ml-3 flex flex-wrap items-center gap-1 sm:contents">
            <Button
              variant="quiet"
              pending={busy("unsure")}
              onClick={() => reply("unsure")}
              className="px-3 sm:px-2.5"
            >
              I’m not sure
            </Button>
            <Button
              variant="quiet"
              pending={busy("not_applicable")}
              onClick={() => reply("not_applicable")}
              className="px-3 sm:px-2.5"
            >
              This doesn’t apply
            </Button>
            {editing ? (
              <ButtonLink href={back!} variant="quiet" className="px-3 sm:px-2.5">
                Cancel
              </ButtonLink>
            ) : (
              <Button
                variant="quiet"
                pending={busy("skipped")}
                onClick={() => reply("skipped")}
                className="px-3 sm:px-2.5"
              >
                Skip for now
              </Button>
            )}
          </div>
        </div>
      </form>

      {editing ? null : (
        <>
          <div hidden={thinking !== null} className="mt-4">
            <div className="-ml-5 flex flex-wrap gap-x-2 gap-y-1">
              <Button variant="quiet" pending={busy("pause")} onClick={() => leave("pause")}>
                {busy("pause") ? "Pausing…" : "Pause and leave"}
              </Button>
              <Button
                variant="quiet"
                pending={busy("category")}
                onClick={() => reply("skipped", true)}
              >
                {busy("category") ? "Skipping…" : "Skip this topic"}
              </Button>
              <Button variant="quiet" onClick={() => setFinishing(true)}>
                Finish now
              </Button>
            </div>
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
                <Button pending={busy("finish")} onClick={() => leave("finish")}>
                  {busy("finish") ? "Finishing…" : "Finish now"}
                </Button>
              </>
            }
          >
            <p>
              Your answers so far are saved. Anything we haven’t asked stays open, and you can come
              back to answer more.
            </p>
          </Modal>
        </>
      )}
    </>
  );
}
