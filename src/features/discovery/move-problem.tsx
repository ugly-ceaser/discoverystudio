import Link from "next/link";
import type { MoveResult } from "./actions";

/** Explains why an answer was not saved. */
export function MoveProblem({ result }: { result: MoveResult | null }) {
  return (
    <p role="alert" className="text-danger mt-3 font-medium empty:hidden">
      {result?.status === "invalid" ? result.error : null}
      {result?.status === "failed"
        ? "We couldn’t save that. Nothing you typed is lost, so please try again."
        : null}
      {result?.status === "limited"
        ? "This answer has been changed too many times to change again."
        : null}
      {result?.status === "stale"
        ? "This changed in another tab or on another device. You’re now seeing the latest version."
        : null}
      {result?.status === "signed_out" ? (
        <>
          You’ve been signed out. Your answer is kept in this browser.{" "}
          <Link href="/sign-in" className="underline underline-offset-4">
            Get a new sign-in link
          </Link>
        </>
      ) : null}
    </p>
  );
}
