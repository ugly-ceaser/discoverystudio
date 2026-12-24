"use client";

import { useEffect, useRef } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { MoveProblem } from "../move-problem";
import { useOpen, Working } from "./review-parts";
import { decide, suggest } from "./suggestion-actions";
import { focusOn, useChange } from "./use-change";

export const PreparingSuggestions = ({ project }: { project: string }) => (
  <Working
    work={() => suggest(project)}
    title="Working out what we’d suggest"
    text="We’re going through everything you approved, to find the decisions nobody has asked you about yet. This can take up to a minute."
    failed="What you approved is safe, but we couldn’t finish our suggestions."
  >
    <ButtonLink href={`/projects/${project}/document`} variant="secondary">
      Go to your document without them
    </ButtonLink>
  </Working>
);

type Status = "waiting" | "accepted" | "refused";

/** The client's decision about one suggestion. They can change their mind later. */
export function Decide({
  project,
  id,
  status,
  text,
}: {
  project: string;
  id: string;
  status: Status;
  /** As it stands now. */
  text: string;
}) {
  const { open, button, show, close } = useOpen();
  const { change, result, setResult, busy } = useChange();
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  const about = `suggestion-${id}`;
  const save = (decision: "accepted" | "refused", words?: string) =>
    change(
      words === undefined ? decision : "save",
      () => decide(project, { suggestions: [id], decision, text: words }),
      () => {
        close();
        focusOn(about);
      },
    );
  if (open)
    return (
      <form
        noValidate
        className="mt-4 max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          save("accepted", box.current!.value);
        }}
      >
        <Field
          label="What should it say?"
          error={result?.status === "invalid" ? result.error : undefined}
        >
          {(props) => (
            <Textarea
              {...props}
              ref={box}
              name="text"
              defaultValue={text}
              onChange={() => result && setResult(null)}
            />
          )}
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="submit" pending={busy("save")}>
            Include my version
          </Button>
          <Button variant="quiet" onClick={close}>
            Cancel
          </Button>
        </div>
        {result?.status === "invalid" ? null : <MoveProblem result={result} />}
      </form>
    );
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        {status !== "accepted" ? (
          <Button
            variant="secondary"
            pending={busy("accepted")}
            aria-describedby={about}
            onClick={() => save("accepted")}
          >
            {status === "refused" ? "Include it after all" : "Include it"}
          </Button>
        ) : null}
        <Button ref={button} variant="quiet" aria-describedby={about} onClick={show}>
          Change it
        </Button>
        {status !== "refused" ? (
          <Button
            variant="quiet"
            pending={busy("refused")}
            aria-describedby={about}
            onClick={() => save("refused")}
          >
            Leave it out
          </Button>
        ) : null}
      </div>
      <MoveProblem result={result} />
    </div>
  );
}

/** Accepts what still waits in one group, and nothing the client decided before. */
export function AcceptGroup({
  project,
  group,
  title,
  waiting,
}: {
  project: string;
  group: string;
  title: string;
  waiting: string[];
}) {
  const { change, result, busy } = useChange();
  return (
    <div className="mt-6">
      <Button
        pending={busy("all")}
        className="min-h-12 w-full px-8 text-base sm:w-auto"
        onClick={() =>
          change(
            "all",
            () => decide(project, { suggestions: waiting, decision: "accepted" }),
            () => focusOn(`group-${group}`),
          )
        }
      >
        Include the rest of these<span className="sr-only">: {title}</span>
      </Button>
      <MoveProblem result={result} />
    </div>
  );
}
