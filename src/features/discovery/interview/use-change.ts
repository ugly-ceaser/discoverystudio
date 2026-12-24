"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { MoveResult } from "../actions";

export const focusOn = (id: string) => document.getElementById(id)?.focus();

/** Runs one change at a time and then shows the page as it is now. */
export function useChange() {
  const router = useRouter();
  const [result, setResult] = useState<MoveResult | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function change(name: string, save: () => Promise<MoveResult>, done: () => void) {
    if (pending) return;
    setWorking(name);
    setResult(null);
    startTransition(async () => {
      // A lost connection rejects instead of returning a result.
      const next = await save().catch(() => ({ status: "failed" }) as const);
      startTransition(() => {
        if (next.status === "ok") done();
        else setResult(next);
        if (next.status === "ok" || next.status === "stale") router.refresh();
      });
    });
  }
  return { change, result, setResult, busy: (name: string) => pending && working === name };
}
