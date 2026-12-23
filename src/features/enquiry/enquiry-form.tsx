"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { checkForm, type FieldErrors } from "@/lib/form";
import { sendEnquiry, type EnquiryResult } from "./actions";
import { enquirySchema, type Enquiry } from "./schema";

const problems = {
  limited: "You’ve sent several questions already. Please try again in an hour.",
  failed: "We couldn’t send your question. Nothing you typed is lost, so please try again.",
};

export function EnquiryForm() {
  const form = useRef<HTMLFormElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<EnquiryResult | null>(null);
  const [pending, startTransition] = useTransition();
  const sent = result?.status === "sent";
  const errors: FieldErrors<Enquiry> = result?.status === "invalid" ? result.errors : {};

  useEffect(() => {
    if (sent) sentHeading.current?.focus();
  }, [sent]);

  function show(next: EnquiryResult) {
    setResult(next);
    const first = next.status === "invalid" && Object.keys(next.errors)[0];
    if (first) (form.current?.elements.namedItem(first) as HTMLElement | null)?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    const { errors: found } = checkForm(enquirySchema, input);
    if (found) return show({ status: "invalid", errors: found });
    setResult(null);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await sendEnquiry(input).catch(() => ({ status: "failed" }) as const);
      startTransition(() => show(next));
    });
  }

  if (sent) {
    return (
      <div>
        <h2 ref={sentHeading} tabIndex={-1} className="text-3xl outline-none sm:text-4xl">
          We’ve got your question
        </h2>
        <p className="mt-4 text-lg leading-relaxed">The team will reply to your email address.</p>
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="grid gap-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Your name" error={errors.name}>
          {(props) => <Input {...props} name="name" autoComplete="name" />}
        </Field>
        <Field label="Email" error={errors.email}>
          {(props) => <Input {...props} name="email" type="email" autoComplete="email" />}
        </Field>
      </div>
      <Field label="Your question" error={errors.message}>
        {(props) => <Textarea {...props} name="message" rows={6} />}
      </Field>
      <div>
        <Button
          type="submit"
          aria-disabled={pending}
          className="min-h-13 w-full px-8 text-base sm:w-auto"
        >
          {pending ? "Sending…" : "Send question"}
        </Button>
        <p role="alert" className="mt-4 font-medium empty:hidden">
          {result?.status === "limited" || result?.status === "failed"
            ? problems[result.status]
            : null}
        </p>
      </div>
    </form>
  );
}
