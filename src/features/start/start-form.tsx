"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { checkForm } from "@/lib/form";
import { IdeaPromise } from "./idea-promise";
import { cn } from "@/lib/utils";
import { startDiscovery, type StartResult } from "./actions";
import { startSchema } from "./schema";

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
  // Set by pressing the button too early. What’s missing then shows until it is filled in.
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState<StartResult | null>(null);
  const [pending, startTransition] = useTransition();
  const ideaInput = useRef<HTMLTextAreaElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const consentInput = useRef<HTMLInputElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const sent = result?.status === "sent";
  const { errors: found } = checkForm(startSchema, { idea, email, consent });
  const missing = askEmail ? (found ?? {}) : { idea: found?.idea };
  const ready = !Object.values(missing).some(Boolean);
  const errors: typeof missing = tried ? missing : {};
  const messages = [
    errors.idea,
    errors.email,
    errors.consent,
    result && !sent ? problems[result.status === "limited" ? "limited" : "failed"] : null,
  ].filter(Boolean);

  // On a slow connection, people type before React is listening.
  useEffect(() => {
    if (ideaInput.current?.value) setIdea(ideaInput.current.value);
  }, []);

  // The email box and the confirmation appear in place, so move focus to them.
  useEffect(() => {
    if (sent) sentHeading.current?.focus();
    else if (askEmail) emailInput.current?.focus();
  }, [askEmail, sent]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setResult(null);
    setTried(!ready);
    if (!ready) {
      const first = missing.idea ? ideaInput : missing.email ? emailInput : consentInput;
      first.current?.focus();
      return;
    }
    if (!askEmail) return setAskEmail(true);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await startDiscovery({ idea, email, consent }).catch(
        () => ({ status: "failed" }) as const,
      );
      startTransition(() => setResult(next));
    });
  }

  const card =
    "w-full max-w-2xl rounded-[20px] bg-white p-3 text-left shadow-[0_8px_32px_-8px_rgb(15_61_62/0.16)]";

  if (sent) {
    return (
      <div data-sun className={`${card} px-6 py-6`}>
        <h2 ref={sentHeading} tabIndex={-1} className="text-3xl outline-none">
          Link sent to your inbox
        </h2>
        <p className="mt-2 text-lg leading-relaxed">
          Follow the link we sent to <strong className="break-words">{result.email}</strong> to
          continue your discovery. It works for 1 hour.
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
        className="placeholder:text-pine/50 block w-full resize-none bg-transparent px-3 py-2 text-lg leading-relaxed outline-none"
      />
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
            className="placeholder:text-pine/50 block min-h-11 w-full bg-transparent text-lg outline-none"
          />
        </div>
      ) : null}
      <div id="start-problem" role="alert" className="px-3 pb-2 font-medium empty:hidden">
        {messages.map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
      <div
        className={cn(
          "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end",
          askEmail && "border-pine border-t pt-3",
        )}
      >
        {askEmail ? (
          <div className="flex flex-1 gap-3 px-3 text-sm leading-relaxed">
            <input
              ref={consentInput}
              id="start-consent"
              type="checkbox"
              required
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? "start-problem" : undefined}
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
          // Looks and reads as off, but still answers a press by saying what’s missing.
          aria-disabled={!ready || pending || undefined}
          pending={pending}
          className="min-h-13 w-full shrink-0 px-7 text-base sm:w-auto"
        >
          {pending ? "Sending your link…" : askEmail ? "Email my link" : "Start with this idea"}
        </Button>
      </div>
    </form>
  );
}
