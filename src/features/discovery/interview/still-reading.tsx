"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Shown while another request is still choosing the next question. */
export function StillReading() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3_000);
    return () => clearInterval(timer);
  }, [router]);
  return (
    <div role="status" className="max-w-prose">
      <h1 className="text-3xl">Reading your answer</h1>
      <p className="text-muted mt-3 text-lg">
        Your answer is saved. Your next question will appear here in a moment.
      </p>
    </div>
  );
}
