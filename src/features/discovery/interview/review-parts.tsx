"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import type { MoveResult } from "../actions";
import { MoveProblem } from "../move-problem";
import { focusOn, useChange } from "./use-change";
import { approveDiscovery, approveTopic, prepare, retireLine, writeLine } from "./review-actions";

/** Asks for slow work once, then shows the page it was for. */
export function Working({
  work,
  title,
  text,
  failed,
  children,
}: {
  work: () => Promise<MoveResult>;
  title: string;
  text: string;
  failed: string;
  /** Another way on when it did not work. */
  children?: ReactNode;
}) {
  const { change, result } = useChange();
  const started = useRef(false);
  const begin = () => change("work", work, () => {});
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    begin();
  });
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl leading-tight sm:text-5xl">{title}</h1>
      {result !== null && result.status !== "stale" ? (
        <>
          <p role="alert" className="mt-4 text-lg leading-relaxed">
            {failed}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={begin}>Try again</Button>
            {children}
          </div>
        </>
      ) : (
        <>
          <p role="status" className="mt-4 text-lg leading-relaxed">
            {text}
          </p>
          <div aria-hidden className="mt-8 grid gap-4">
            {["w-full", "w-10/12", "w-11/12", "w-7/12"].map((width, index) => (
              <span
                key={width}
                className={`draft-line bg-rule h-4 rounded-sm ${width}`}
                style={{ "--at": `${index * 220}ms` } as React.CSSProperties}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Shown while answers are still being read. */
export const Preparing = ({ project }: { project: string }) => (
  <Working
    work={() => prepare(project)}
    title="Getting your review ready"
    text="We’re reading your answers once more and checking that they fit together. This can take up to a minute."
    failed="Your answers are safe, but we couldn’t get the review ready."
  />
);

type Place = { project: string; item: string; topic: string };

/** A box for the client's own words. Nothing typed is lost when saving fails. */
function WriteForm({
  project,
  item,
  topic,
  finding,
  text = "",
  label,
  hint,
  onClose,
  children,
}: Place & {
  finding?: string;
  text?: string;
  label: string;
  hint?: string;
  onClose: () => void;
  children?: (change: ReturnType<typeof useChange>) => ReactNode;
}) {
  const changing = useChange();
  const { change, result, setResult, busy } = changing;
  const box = useRef<HTMLTextAreaElement>(null);
  const key = useRef<string | null>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <form
      noValidate
      className="mt-3 max-w-2xl"
      onSubmit={(event) => {
        event.preventDefault();
        const words = box.current!.value;
        // The same key again after a lost reply, so the words are saved once.
        key.current ??= crypto.randomUUID();
        change(
          "save",
          () => writeLine(project, { key: key.current, item, finding, text: words }),
          () => {
            onClose();
            focusOn(`topic-${topic}`);
          },
        );
      }}
    >
      <Field
        label={label}
        hint={hint}
        error={result?.status === "invalid" ? result.error : undefined}
      >
        {(props) => (
          <Textarea
            {...props}
            ref={box}
            name="text"
            defaultValue={text}
            onChange={() => {
              key.current = null;
              if (result) setResult(null);
            }}
          />
        )}
      </Field>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" pending={busy("save")}>
          Save my words
        </Button>
        {children?.(changing)}
        <Button variant="quiet" onClick={onClose}>
          Cancel
        </Button>
      </div>
      {result?.status === "invalid" ? null : <MoveProblem result={result} />}
    </form>
  );
}

/** Opens a form in place of its button, and gives the keyboard back when it closes. */
export function useOpen() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Saving moves the focus on by itself, so only Cancel leaves it nowhere.
    if (wasOpen.current && !open && document.activeElement === document.body)
      button.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return { open, button, show: () => setOpen(true), close: () => setOpen(false) };
}

export function EditLine({ finding, text, ...place }: Place & { finding: string; text: string }) {
  const { open, button, show, close } = useOpen();
  if (!open)
    return (
      <Button
        ref={button}
        variant="quiet"
        className="mt-2 -ml-5"
        onClick={show}
        aria-describedby={`line-${finding}`}
      >
        Change
      </Button>
    );
  return (
    <WriteForm {...place} finding={finding} text={text} label="What should it say?" onClose={close}>
      {({ change, busy }) => (
        <Button
          variant="secondary"
          pending={busy("remove")}
          onClick={() =>
            change(
              "remove",
              () => retireLine(place.project, { finding }),
              () => focusOn(`topic-${place.topic}`),
            )
          }
        >
          Remove this line
        </Button>
      )}
    </WriteForm>
  );
}

export function SettlePoint({ finding, ...place }: Place & { finding: string }) {
  const { open, button, show, close } = useOpen();
  const { change, result, busy } = useChange();
  if (open)
    return <WriteForm {...place} finding={finding} label="How should it be?" onClose={close} />;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <Button
          ref={button}
          variant="secondary"
          onClick={show}
          aria-describedby={`line-${finding}`}
        >
          Settle this
        </Button>
        <Button
          variant="quiet"
          pending={busy("dismiss")}
          aria-describedby={`line-${finding}`}
          onClick={() =>
            change(
              "dismiss",
              () => retireLine(place.project, { finding }),
              () => focusOn(`topic-${place.topic}`),
            )
          }
        >
          This isn’t a problem
        </Button>
      </div>
      <MoveProblem result={result} />
    </div>
  );
}

export function AddWords(place: Place) {
  const { open, button, show, close } = useOpen();
  if (open)
    return <WriteForm {...place} label="What would you like to say about it?" onClose={close} />;
  return (
    <Button
      ref={button}
      variant="quiet"
      className="-ml-5"
      onClick={show}
      aria-describedby={`line-${place.item}`}
    >
      Add this
    </Button>
  );
}

export function ApproveTopic({
  project,
  category,
  title,
  findings,
}: {
  project: string;
  category: string;
  title: string;
  findings: string[];
}) {
  const { change, result, busy } = useChange();
  return (
    <div className="mt-5">
      <Button
        pending={busy("approve")}
        className="min-h-12 w-full px-8 text-base sm:w-auto"
        onClick={() =>
          change(
            "approve",
            () => approveTopic(project, { category, findings }),
            () => focusOn(`topic-${category}`),
          )
        }
      >
        This is right<span className="sr-only">: approve {title}</span>
      </Button>
      <MoveProblem result={result} />
    </div>
  );
}

export function ApproveAll({
  project,
  version,
  next,
}: {
  project: string;
  version: number;
  /** The first topic that still waits. Null when everything is ready. */
  next: { key: string; title: string } | null;
}) {
  const { change, result, busy } = useChange();
  return (
    <div className="border-rule mt-5 border-t pt-5">
      {next ? (
        <p className="leading-relaxed">
          Approve each topic first. Next is{" "}
          <a
            href={`#topic-${next.key}`}
            className="text-pine font-semibold underline underline-offset-4"
          >
            {next.title}
          </a>
          .
        </p>
      ) : (
        <>
          <p className="leading-relaxed">
            You’re confirming that we understood you. You’ll approve the finished document
            separately.
          </p>
          <Button
            pending={busy("approve")}
            className="mt-4 min-h-13 w-full px-8 text-base"
            onClick={() =>
              change(
                "approve",
                () => approveDiscovery(project, { version }),
                () => focusOn("approval"),
              )
            }
          >
            Approve everything
          </Button>
        </>
      )}
      <MoveProblem result={result} />
    </div>
  );
}
