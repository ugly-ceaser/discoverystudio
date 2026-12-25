"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";
import { saveReview } from "./actions";
import { SEVERITIES, VERDICTS } from "./labels";

export function ReviewForm({ run, id }: { run: string; id: string }) {
  const [result, action, pending] = useActionState(saveReview, null);
  const [verdict, setVerdict] = useState("");
  const faulty = verdict !== "" && verdict !== "CORRECT";
  return (
    <form action={action} className="grid max-w-xl gap-4">
      <input type="hidden" name="run" value={run} />
      <input type="hidden" name="case" value={id} />
      <Field label="What do you think of it?">
        {(props) => (
          <Select
            {...props}
            name="verdict"
            required
            value={verdict}
            onChange={(event) => setVerdict(event.target.value)}
          >
            <option value="">Choose one</option>
            {Object.entries(VERDICTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {faulty ? (
        <>
          <Field label="How bad is it?">
            {(props) => (
              <Select {...props} name="severity" required defaultValue="">
                <option value="">Choose one</option>
                {Object.entries(SEVERITIES).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="What is wrong?">
            {(props) => (
              <Textarea
                {...props}
                name="explanation"
                required
                maxLength={1000}
                className="min-h-20"
              />
            )}
          </Field>
          <Field label="What should it have said?" hint="You can leave this empty.">
            {(props) => (
              <Textarea {...props} name="correction" maxLength={1000} className="min-h-20" />
            )}
          </Field>
        </>
      ) : (
        <>
          <input type="hidden" name="severity" value="" />
          <input type="hidden" name="explanation" value="" />
          <input type="hidden" name="correction" value="" />
        </>
      )}
      <div>
        <Button type="submit" pending={pending} variant="secondary">
          {pending ? "Saving…" : "Save my opinion"}
        </Button>
      </div>
      <p
        role="status"
        className={result?.ok === false ? "text-danger text-sm font-medium" : "text-sm font-medium"}
      >
        {result?.message}
      </p>
    </form>
  );
}
