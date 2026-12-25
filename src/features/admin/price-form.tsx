"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { dollars, PRICE_RANGE, readPrice } from "@/lib/money";
import { setPrice, type AdminResult } from "./actions";

const range = `${dollars(PRICE_RANGE.min)} to ${dollars(PRICE_RANGE.max)}`;

/** Asks once more before the price changes, because it counts for everybody at once. */
export function PriceForm({ now }: { now: number }) {
  const [text, setText] = useState("");
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<AdminResult>(null);
  const price = readPrice(text);
  const problems = {
    price:
      price === null
        ? `Write a price from ${range}, such as 9 or 9.50.`
        : price === now
          ? "That is the price already."
          : undefined,
    reason: reason.trim() ? undefined : "Write a reason.",
  };

  function ask() {
    setTried(true);
    setResult(null);
    if (!problems.price && !problems.reason) setAsking(true);
  }

  async function change() {
    if (pending) return;
    setPending(true);
    const answer = await setPrice({ from: now, to: price, reason }).catch((): AdminResult => ({
      ok: false,
      message: "We couldn’t tell if that worked. Reload the page to see the price.",
    }));
    setPending(false);
    setAsking(false);
    setResult(answer);
    if (!answer?.ok) return;
    setText("");
    setReason("");
    setTried(false);
  }

  return (
    <>
      <form
        noValidate
        className="grid max-w-xl gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          ask();
        }}
      >
        <Field
          label="New price in dollars"
          hint={`From ${range}.`}
          error={tried ? problems.price : undefined}
        >
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              autoComplete="off"
              maxLength={10}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="max-w-40"
            />
          )}
        </Field>
        <Field
          label="Reason"
          hint="Kept in the log with your email address."
          error={tried ? problems.reason : undefined}
        >
          {(props) => (
            <Textarea
              {...props}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="min-h-20"
            />
          )}
        </Field>
        <div>
          <Button type="submit">Change the price</Button>
        </div>
        <p
          role="status"
          className={
            result?.ok === false ? "text-danger text-sm font-medium" : "text-sm font-medium"
          }
        >
          {result?.message}
        </p>
      </form>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`Change the price from ${dollars(now)} to ${dollars(price ?? now)}?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Keep {dollars(now)}
            </Button>
            <Button pending={pending} onClick={change}>
              {pending ? "Changing…" : `Yes, make it ${dollars(price ?? now)}`}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed">
          The website shows it straight away, and everybody who pays from now on pays it. Payments
          that were already made stay as they are.
        </p>
      </Modal>
    </>
  );
}
