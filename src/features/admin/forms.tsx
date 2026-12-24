"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { reopenDiscovery, resendDocument, type AdminResult } from "./actions";

function Result({ result }: { result: AdminResult }) {
  return (
    <p
      role="status"
      className={result?.ok === false ? "text-danger text-sm font-medium" : "text-sm font-medium"}
    >
      {result?.message}
    </p>
  );
}

export function ReopenForm({ project, version }: { project: string; version: number }) {
  const [result, action, pending] = useActionState(reopenDiscovery, null);
  if (result?.ok) return <Result result={result} />;
  return (
    <form action={action} className="grid max-w-xl gap-4">
      <input type="hidden" name="project" value={project} />
      <input type="hidden" name="version" value={version} />
      <Field label="Reason" hint="Kept in the log with your email address.">
        {(props) => (
          <Textarea {...props} name="reason" required maxLength={500} className="min-h-20" />
        )}
      </Field>
      <div>
        <Button type="submit" pending={pending} variant="secondary">
          {pending ? "Reopening…" : "Allow 5 more questions"}
        </Button>
      </div>
      <Result result={result} />
    </form>
  );
}

export function ResendForm({ reference, version }: { reference: string; version: number }) {
  const [result, action, pending] = useActionState(resendDocument, null);
  return (
    <form action={action}>
      <input type="hidden" name="reference" value={reference} />
      {result?.ok ? null : (
        <Button
          type="submit"
          pending={pending}
          variant="secondary"
          aria-label={`Email again, version ${version}`}
        >
          {pending ? "Sending…" : "Email again"}
        </Button>
      )}
      <Result result={result} />
    </form>
  );
}
