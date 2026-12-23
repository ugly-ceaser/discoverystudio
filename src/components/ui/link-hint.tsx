"use client";

import { useLinkStatus } from "next/link";

/** A highlighter stroke along the bottom of a link while the next page loads. The link must be `relative`. */
export function LinkHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className="link-hint" data-pending={pending || undefined} />;
}
