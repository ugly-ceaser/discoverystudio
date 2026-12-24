"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Thinking } from "./thinking";

/** Shown while another request is still choosing the next question. */
export function StillReading() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3_000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <>
      <p className="text-muted mb-6 max-w-prose text-lg">
        Your answer is saved. Your next question will appear here in a moment.
      </p>
      <Thinking />
    </>
  );
}
