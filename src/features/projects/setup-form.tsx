"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { checkForm, type FieldErrors } from "@/lib/form";
import { saveStep, type SaveResult } from "./actions";
import { PROJECT_TYPES, STEP_COUNT, stepSchemas, type SetupValues } from "./schema";

const titles = ["Name your project", "What are you building?", "Tell us about you"];

/** One setup step at a time. Each is saved before the next appears. */
export function SetupForm({
  id,
  step,
  stepsDone,
  values,
}: {
  id: string;
  step: number;
  stepsDone: number;
  values: SetupValues;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [pending, startTransition] = useTransition();
  const errors: FieldErrors<SetupValues> = result?.status === "invalid" ? result.errors : {};
  const editing = stepsDone >= STEP_COUNT;

  // The next step replaces this one in place, so tell screen readers.
  useEffect(() => {
    if (shownStep.current !== step) heading.current?.focus();
    shownStep.current = step;
  }, [step]);

  function show(next: SaveResult) {
    setResult(next);
    if (next.status !== "invalid") return;
    const first = form.current?.elements.namedItem(Object.keys(next.errors)[0]!);
    ((first instanceof RadioNodeList ? first[0] : first) as HTMLElement | null)?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    const { errors: found } = checkForm<Partial<SetupValues>>(stepSchemas[step - 1]!, input);
    if (found) return show({ status: "invalid", errors: found });
    setResult(null);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await saveStep(id, step, input).catch(() => ({ status: "failed" }) as const);
      startTransition(() => {
        if (next.status !== "saved") return show(next);
        const goOn = !editing && step < stepsDone;
        router.push(`/projects/${id}${goOn ? `?step=${step + 1}` : ""}`);
      });
    });
  }

  return (
    // The key gives each step fresh inputs.
    <form key={step} ref={form} onSubmit={submit} noValidate className="mt-10 max-w-xl">
      <p className="text-muted text-sm font-semibold">
        Step {step} of {STEP_COUNT}
      </p>
      <h1 ref={heading} tabIndex={-1} className="mt-1 mb-6 text-3xl outline-none">
        {titles[step - 1]}
      </h1>

      {step === 1 ? (
        <Field label="Project name" hint="A working title is fine." error={errors.name}>
          {(props) => (
            <Input {...props} name="name" maxLength={100} defaultValue={values.name ?? ""} />
          )}
        </Field>
      ) : null}

      {step === 2 ? (
        <fieldset aria-describedby={errors.type ? "type-error" : undefined}>
          <legend className="sr-only">What are you building?</legend>
          <div className="grid gap-2">
            {Object.entries(PROJECT_TYPES).map(([value, label]) => (
              <label
                key={value}
                className="border-control has-checked:border-pine has-checked:bg-mist hover:bg-mist flex min-h-13 cursor-pointer items-center gap-3 rounded-md border px-4"
              >
                <input
                  type="radio"
                  name="type"
                  value={value}
                  defaultChecked={values.type === value}
                  className="accent-pine size-5 shrink-0"
                />
                {label}
              </label>
            ))}
          </div>
          {errors.type ? (
            <p id="type-error" className="text-danger mt-2 text-sm font-medium">
              {errors.type}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {step === 3 ? (
        <div className="grid gap-5">
          <Field label="Company (optional)" error={errors.company}>
            {(props) => (
              <Input
                {...props}
                name="company"
                autoComplete="organization"
                maxLength={100}
                defaultValue={values.company ?? ""}
              />
            )}
          </Field>
          <Field
            label="Your role (optional)"
            hint="For example, founder or product manager."
            error={errors.client_role}
          >
            {(props) => (
              <Input
                {...props}
                name="client_role"
                autoComplete="organization-title"
                maxLength={100}
                defaultValue={values.client_role ?? ""}
              />
            )}
          </Field>
        </div>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="submit" aria-disabled={pending}>
          {pending ? "Saving…" : editing ? "Save changes" : "Save and continue"}
        </Button>
        {editing ? (
          <ButtonLink href={`/projects/${id}`} variant="quiet">
            Cancel
          </ButtonLink>
        ) : step > 1 ? (
          <ButtonLink href={`/projects/${id}?step=${step - 1}`} variant="quiet">
            Back
          </ButtonLink>
        ) : null}
      </div>
      <p role="alert" className="mt-4 font-medium empty:hidden">
        {result?.status === "failed"
          ? "We couldn’t save this step. Nothing you typed is lost, so please try again."
          : null}
        {result?.status === "signed_out" ? (
          <>
            You’ve been signed out.{" "}
            <Link href="/sign-in" className="underline underline-offset-4">
              Get a new sign-in link
            </Link>
          </>
        ) : null}
      </p>
      {editing ? null : (
        <p className="text-muted mt-6 text-sm">
          Each step is saved when you continue. You can leave and come back any time.
        </p>
      )}
    </form>
  );
}
