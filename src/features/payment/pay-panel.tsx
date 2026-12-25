"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { checkAgain, pay, type PayResult } from "./actions";
import { openPopup } from "./popup";

const problems: Partial<Record<PayResult["status"], string>> = {
  open: "Paystack hasn’t told us about a payment yet. A bank transfer can take a few minutes.",
  waiting: "Your bank is still working on it. You can close this page: we’ll email you the PDF.",
  declined: "That payment didn’t go through. Please try again, or pay another way.",
  changed: "The price just changed. This is the new amount, and you haven’t been charged.",
  stale: "This changed in another tab. You’re now seeing the latest version.",
  limited: "That’s too many tries in one hour. Please wait a while. You haven’t been charged.",
  signed_out: "You’ve been signed out. Sign in again to go on.",
  failed: "We couldn’t reach the payment page. You haven’t been charged, so please try again.",
};
const CLOSED =
  "You closed the payment window before we saw a payment. If you’ve already sent a bank transfer, check again in a few minutes.";
const UNCHECKED =
  "We couldn’t check your payment just now. Please check again before you pay twice.";
const UNAVAILABLE = "The payment window didn’t open. You can pay on Paystack’s own page instead.";

/** How often we ask by ourselves, and for how long. */
const EVERY_MS = 4_000;
const SOON = 5;
const LONG = 30;

/** Paying in Paystack's window, and what happens on this page afterwards. */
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
  /** Whether they just came back from Paystack's own page without a confirmed payment. */
  returned: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [working, setWorking] = useState<"pay" | "check" | null>(null);
  const [problem, setProblem] = useState<string | null>(returned ? problems.open! : null);
  const [mayHavePaid, setMayHavePaid] = useState(returned);
  /** Paystack's own page, for a browser that cannot show the window. */
  const [ownPage, setOwnPage] = useState<string | null>(null);
  const here = useRef(true);
  const paid = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // This panel makes room for the download, which is what they came for.
      if (paid.current) document.getElementById("download")?.focus();
    };
  }, []);

  /** Asks our server, which asks Paystack. Again and again while the bank is working. */
  async function confirm(end: "success" | "closed" | "asked") {
    setWorking("check");
    let status: PayResult["status"] = "failed";
    for (let time = 1; here.current; time++) {
      ({ status } = await checkAgain(project, version).catch((): PayResult => ({
        status: "failed",
      })));
      const again = status === "waiting" ? LONG : end === "success" ? SOON : 1;
      if (!["open", "waiting", "failed"].includes(status) || time >= again) break;
      if (status === "waiting") setProblem(problems.waiting!);
      await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
    }
    if (!here.current) return;
    if (status === "paid") return finish();
    setWorking(null);
    setMayHavePaid(status !== "declined");
    setProblem(
      status === "failed"
        ? UNCHECKED
        : status === "open" && end === "closed"
          ? CLOSED
          : (problems[status] ?? null),
    );
    if (status === "stale") router.refresh();
  }

  function finish() {
    paid.current = true;
    toast.success("Payment received. Your PDF is ready.");
    router.refresh();
  }

  async function start() {
    if (working) return;
    setWorking("pay");
    setProblem(null);
    setOwnPage(null);
    const result = await pay(project, { version, amount }).catch((): PayResult => ({
      status: "failed",
    }));
    if (!here.current) return;
    if (result.status === "ok") {
      const end = await openPopup(result.url).catch(() => "unavailable" as const);
      if (!here.current) return;
      if (end !== "unavailable") return confirm(end);
      setWorking(null);
      setOwnPage(result.url);
      return setProblem(UNAVAILABLE);
    }
    if (result.status === "paid") return finish();
    setWorking(null);
    if (result.status === "waiting") setMayHavePaid(true);
    setProblem(problems[result.status] ?? null);
    if (["changed", "stale"].includes(result.status)) router.refresh();
  }

  function check() {
    if (working) return;
    setProblem(null);
    void confirm("asked");
  }

  return (
    <>
      {working === "check" ? null : (
        <Button
          pending={working === "pay"}
          className="mt-5 min-h-13 w-full px-8 text-base"
          onClick={start}
        >
          Pay {dollars} and get the PDF
        </Button>
      )}
      {mayHavePaid || working === "check" ? (
        <Button
          variant="secondary"
          pending={working === "check"}
          className="mt-3 min-h-13 w-full"
          onClick={check}
        >
          {working === "check" ? "Checking your payment…" : "I’ve paid, check again"}
        </Button>
      ) : null}
      <p role="alert" className="mt-3 leading-relaxed font-medium empty:hidden">
        {problem}
      </p>
      {ownPage ? (
        <a
          href={ownPage}
          className="text-pine inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        >
          Go to Paystack’s page
        </a>
      ) : null}
      <p className="text-muted mt-3 text-sm leading-relaxed">
        You pay {naira} in Paystack’s secure window. We never see your card. The naira amount
        follows the dollar. We email the PDF as soon as you pay, so we don’t give refunds.{" "}
        <Link href="/refunds" target="_blank" className="underline underline-offset-4">
          About refunds
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>{" "}
        <a href="https://www.exchangerate-api.com" className="underline underline-offset-4">
          Rates By Exchange Rate API
        </a>
      </p>
    </>
  );
}
