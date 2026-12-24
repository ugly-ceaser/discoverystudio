"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { checkAgain, pay, type PayResult } from "./actions";

const problems: Partial<Record<PayResult["status"], string>> = {
  open: "Paystack hasn’t told us about a payment yet. A bank transfer can take a few minutes.",
  changed: "The dollar rate just changed, so this is the new amount in naira.",
  stale: "This changed in another tab. You’re now seeing the latest version.",
  limited: "That’s too many tries in one hour. Please wait a while. You haven’t been charged.",
  signed_out: "You’ve been signed out. Sign in again to go on.",
  failed: "We couldn’t reach the payment page. You haven’t been charged, so please try again.",
};

/** The way to Paystack, and back again when a payment takes its time. */
export function PayPanel({
  project,
  version,
  amount,
  dollars,
  naira,
  returned,
}: {
  project: string;
  version: number;
  /** In kobo, as shown. */
  amount: number;
  dollars: string;
  naira: string;
  /** Whether they just came back from Paystack without a confirmed payment. */
  returned: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [working, setWorking] = useState<"pay" | "check" | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(returned ? problems.open! : null);
  const busy = (what: "pay" | "check") => (pending || leaving) && working === what;
  function run(what: "pay" | "check", action: () => Promise<PayResult>) {
    if (pending || leaving) return;
    setWorking(what);
    setProblem(null);
    startTransition(async () => {
      const result = await action().catch((): PayResult => ({ status: "failed" }));
      if (result.status === "ok") {
        setLeaving(true);
        window.location.assign(result.url);
        return;
      }
      startTransition(() => {
        setProblem(problems[result.status] ?? null);
        if (["paid", "changed", "stale"].includes(result.status)) router.refresh();
      });
    });
  }
  return (
    <>
      <Button
        pending={busy("pay")}
        className="mt-5 min-h-13 w-full px-8 text-base"
        onClick={() => run("pay", () => pay(project, { version, amount }))}
      >
        Pay {dollars} and get the PDF
      </Button>
      <p className="text-muted mt-3 text-sm leading-relaxed">
        You pay {naira} on Paystack’s secure page. We never see your card. The naira amount follows
        the dollar.{" "}
        <a href="https://www.exchangerate-api.com" className="underline underline-offset-4">
          Rates By Exchange Rate API
        </a>
      </p>
      <p role="alert" className="mt-3 leading-relaxed font-medium empty:hidden">
        {problem}
      </p>
      {returned ? (
        <Button
          variant="secondary"
          pending={busy("check")}
          className="mt-3 min-h-12 w-full"
          onClick={() => run("check", () => checkAgain(project, version))}
        >
          I’ve paid, check again
        </Button>
      ) : null}
    </>
  );
}
