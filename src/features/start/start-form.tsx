"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { checkForm, type FieldErrors } from "@/lib/form";
import { IdeaPromise } from "./idea-promise";
import { cn } from "@/lib/utils";
import { startDiscovery, type StartResult } from "./actions";
import { startSchema, type Start } from "./schema";

const problems = {
  limited: "That’s a lot of requests in a short time. Check your inbox, or try again in an hour.",
  failed: "We couldn’t send your link. Nothing you typed is lost, so please try again.",
};

/** Asks for the idea, then the email, in one place. Then emails a private link. */
export function StartForm({ label = "What do you want to build?" }: { label?: string }) {
  const [idea, setIdea] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [askEmail, setAskEmail] = useState(false);
  const [result, setResult] = useState<StartResult | null>(null);
  const [pending, startTransition] = useTransition();
  const ideaInput = useRef<HTMLTextAreaElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const sent = result?.status === "sent";
  const errors: FieldErrors<Start> = result?.status === "invalid" ? result.errors : {};
  const problem =
    errors.idea ??
    errors.email ??
    errors.consent ??
    (result?.status === "limited" || result?.status === "failed" ? problems[result.status] : null);

  // The email box and the confirmation appear in place, so move focus to them.
  useEffect(() => {
    if (sent) sentHeading.current?.focus();
    else if (askEmail) emailInput.current?.focus();
  }, [askEmail, sent]);

  function show(next: StartResult) {
    setResult(next);
    if (next.status !== "invalid") return;
    (next.errors.idea ? ideaInput : emailInput).current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const { errors: found } = checkForm(startSchema, { idea, email, consent });
    if (found?.idea) return show({ status: "invalid", errors: { idea: found.idea } });
    if (!askEmail) {
      setResult(null);
      setAskEmail(true);
      return;
    }
    if (found) return show({ status: "invalid", errors: found });
    setResult(null);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await startDiscovery({ idea, email, consent }).catch(
        () => ({ status: "failed" }) as const,
      );
      startTransition(() => show(next));
    });
  }

  const card =
    "w-full max-w-2xl rounded-[20px] bg-white p-3 text-left shadow-[0_8px_32px_-8px_rgb(15_61_62/0.16)]";

  if (sent) {
    return (
      <div data-sun className={`${card} px-6 py-6`}>
        <h2 ref={sentHeading} tabIndex={-1} className="text-3xl outline-none">
          Check your email
        </h2>
        <p className="mt-2 text-lg leading-relaxed">
          Your private discovery link is on its way to{" "}
          <strong className="break-words">{result.email}</strong>. It works for 1 hour.
        </p>
        <button
          type="button"
          onClick={() => setResult(null)}
          className="mt-2 min-h-11 font-semibold underline underline-offset-4"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form
      data-sun
      noValidate
      onSubmit={submit}
      className={`${card} focus-within:outline-pine focus-within:outline-3 focus-within:outline-offset-4`}
    >
      <label htmlFor="idea" className={cn("block px-3 pt-2 font-semibold", askEmail && "sr-only")}>
        {label}
      </label>
      <textarea
        ref={ideaInput}
        id="idea"
        // One line once the email box appears, so the button stays on screen.
        rows={askEmail ? 1 : 2}
        maxLength={4000}
        value={idea}
        onChange={(event) => setIdea(event.target.value)}
        placeholder="I want an app to sell my products"
        aria-invalid={errors.idea ? true : undefined}
        aria-describedby={errors.idea ? "start-problem" : undefined}
        className="placeholder:text-muted block w-full resize-none bg-transparent px-3 py-2 text-lg leading-relaxed outline-none"
      />
      <p id="start-problem" role="alert" className="px-3 pb-2 font-medium empty:hidden">
        {problem}
      </p>
      {askEmail ? (
        <div className="border-pine border-t px-3 py-2 sm:flex sm:items-center sm:gap-4">
          <label htmlFor="start-email" className="block shrink-0 font-semibold">
            Please enter your email
          </label>
          <input
            ref={emailInput}
            id="start-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "start-problem" : undefined}
            className="placeholder:text-muted block min-h-11 w-full bg-transparent text-lg outline-none"
          />
        </div>
      ) : null}
      <div
        className={cn(
          "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end",
          askEmail && "border-pine border-t pt-3",
        )}
      >
        {askEmail ? (
          <div className="flex flex-1 gap-3 px-3 text-sm leading-relaxed">
            <input
              id="start-consent"
              type="checkbox"
              required
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="checkbox mt-0.5 size-5 shrink-0"
            />
            <p>
              <label htmlFor="start-consent">
                I agree to Discovery Studio saving my idea and email, and using AI to help create my
                Product Blueprint.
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
        ) : (
          <IdeaPromise className="flex-1 px-3 text-sm leading-relaxed" />
        )}
        <Button
          type="submit"
          disabled={askEmail && !consent}
          pending={pending}
          className="min-h-13 w-full shrink-0 px-7 text-base sm:w-auto"
        >
          {pending ? "Sending your link…" : askEmail ? "Email my link" : "Start with this idea"}
        </Button>
      </div>
    </form>
  );
}
