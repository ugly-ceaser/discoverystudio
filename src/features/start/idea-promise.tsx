import Link from "next/link";

/** Said wherever somebody types an idea. Matches /privacy. */
export function IdeaPromise({ className }: { className?: string }) {
  return (
    <p className={className}>
      Your project details are kept private and are not shared with other clients. You decide who
      gets to see your project. {/* A new tab, so nothing typed here is lost. */}
      <Link href="/privacy" target="_blank" className="font-semibold underline underline-offset-4">
        Learn how we protect your privacy
        <span className="sr-only"> (opens in a new tab)</span>
      </Link>
    </p>
  );
}
