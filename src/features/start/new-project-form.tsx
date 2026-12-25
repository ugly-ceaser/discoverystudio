"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { STEP_COUNT } from "@/features/projects/schema";
import { checkForm, type FieldErrors } from "@/lib/form";
import { IdeaPromise } from "./idea-promise";
import { startProject, type NewProjectResult } from "./actions";
import { newProjectSchema, type NewProject } from "./schema";

/**
 * Another idea from someone who is signed in. We know their address already, so this is
 * the first setup step of the new project, and no email is needed.
 */
export function NewProjectForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<NewProjectResult | null>(null);
  const [pending, startTransition] = useTransition();
  const errors: FieldErrors<NewProject> = result?.status === "invalid" ? result.errors : {};

  function show(next: NewProjectResult) {
    setResult(next);
    if (next.status !== "invalid") return;
    const first = (["name", "idea", "consent"] as const).find((field) => next.errors[field]);
    (form.current?.elements.namedItem(first!) as HTMLElement | null)?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const input = {
      name: data.get("name"),
      idea: data.get("idea"),
      consent: data.get("consent") === "on",
    };
    const { errors: found } = checkForm(newProjectSchema, input);
    if (found) return show({ status: "invalid", errors: found });
    setResult(null);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await startProject(input).catch(() => ({ status: "failed" }) as const);
      startTransition(() => {
        if (next.status !== "created") return show(next);
        // Going back must not offer to create it again.
        router.replace(`/projects/${next.id}`);
      });
    });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="max-w-xl">
      <p className="text-muted text-sm font-semibold">Step 1 of {STEP_COUNT}</p>
      <h1 className="mt-1 mb-6 text-3xl">Start another idea</h1>
      <div className="grid gap-6">
        <Field label="Project name" hint="A working title is fine." error={errors.name}>
          {(props) => <Input {...props} name="name" maxLength={100} />}
        </Field>
        <Field
          label="What do you want to build?"
          hint="Say it in your own words. Our questions will follow from this."
          error={errors.idea}
        >
          {(props) => (
            <Textarea
              {...props}
              name="idea"
              rows={5}
              maxLength={4000}
              placeholder="I want an app to sell my products"
            />
          )}
        </Field>
        <IdeaPromise className="text-sm leading-relaxed" />
        <div>
          <div className="flex gap-3 text-sm leading-relaxed">
            <input
              id="consent"
              name="consent"
              type="checkbox"
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? "consent-error" : undefined}
              className="checkbox mt-0.5 size-5 shrink-0"
            />
            <p>
              <label htmlFor="consent">
                I agree to Discovery Studio saving this idea, and using AI to help create my Product
                Blueprint.
              </label>{" "}
              {/* A new tab, so nothing typed here is lost. */}
              <Link
                href="/consent"
                target="_blank"
                className="font-semibold underline underline-offset-4"
              >
                Read the consent form
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>
            </p>
          </div>
          {errors.consent ? (
            <p id="consent-error" className="text-danger mt-2 text-sm font-medium">
              {errors.consent}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="submit" pending={pending}>
          {pending ? "Saving…" : "Save and continue"}
        </Button>
        <ButtonLink href="/projects" variant="quiet">
          Cancel
        </ButtonLink>
      </div>
      <p role="alert" className="mt-4 font-medium empty:hidden">
        {result?.status === "failed"
          ? "We couldn’t save your idea. Nothing you typed is lost, so please try again."
          : null}
        {result?.status === "limited"
          ? "You’ve started several ideas in a short time. Please try again in an hour."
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
    </form>
  );
}
