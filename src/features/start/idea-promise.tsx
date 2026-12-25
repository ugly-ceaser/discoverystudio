import Link from "next/link";

/** Said wherever somebody types an idea. Matches /privacy. */
export function IdeaPromise({ className }: { className?: string }) {
  return (
    <p className={className}>
      Your idea belongs to you. Our team can’t open it in our dashboard unless you allow it.{" "}
      {/* A new tab, so nothing typed here is lost. */}
      <Link href="/privacy" target="_blank" className="font-semibold underline underline-offset-4">
        How we keep it private
        <span className="sr-only"> (opens in a new tab)</span>
      </Link>
    </p>
  );
}
