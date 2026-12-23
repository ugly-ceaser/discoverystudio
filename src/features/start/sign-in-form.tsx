"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { signIn, type SignInResult } from "./actions";

const problems = {
  limited: "That’s a lot of requests in a short time. Check your inbox, or try again in an hour.",
  failed: "We couldn’t send your link. Please try again.",
};

export function SignInForm({ returning }: { returning: boolean }) {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<SignInResult | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const sent = result?.status === "sent";

  useEffect(() => {
    if (sent) sentHeading.current?.focus();
    else if (result?.status === "invalid") input.current?.focus();
  }, [result, sent]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setResult(null);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await signIn({ email }).catch(() => ({ status: "failed" }) as const);
      startTransition(() => setResult(next));
    });
  }

  if (sent) {
    return (
      <div>
        <h1 ref={sentHeading} tabIndex={-1} className="text-4xl outline-none sm:text-5xl">
          Check your email
        </h1>
        <p className="mt-4 text-lg leading-relaxed">
          If <strong className="break-words">{result.email}</strong> has a project with us, a
          sign-in link is on its way. It works for 1 hour.
        </p>
        <p className="mt-3 text-lg leading-relaxed">
          Nothing after a few minutes? Check your spam folder and the spelling above.
        </p>
        <button
          type="button"
          onClick={() => setResult(null)}
          className="mt-4 min-h-11 font-semibold underline underline-offset-4"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1 className="text-4xl leading-tight sm:text-5xl">
        {returning ? "Welcome back" : "Continue your project"}
      </h1>
      <p className="mt-4 mb-8 text-lg leading-relaxed">
        Enter the email you started with and we’ll send a link that opens your project where you
        left it. No password needed.
      </p>
      <Field label="Email" error={result?.status === "invalid" ? result.errors.email : undefined}>
        {(props) => (
          <Input
            {...props}
            ref={input}
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </Field>
      <Button
        type="submit"
        pending={pending}
        className="mt-5 min-h-13 w-full px-8 text-base sm:w-auto"
      >
        {pending ? "Sending…" : "Email my sign-in link"}
      </Button>
      <p role="alert" className="mt-4 font-medium empty:hidden">
        {result?.status === "limited" || result?.status === "failed"
          ? problems[result.status]
          : null}
      </p>
    </form>
  );
}
