"use client";

import { SubmitButton } from "@/components/ui/submit-button";
import { clearDrafts } from "@/features/discovery/drafts";
import { signOut } from "./actions";

export function SignOut({ email }: { email: string }) {
  return (
    // Unsaved answers must not stay behind on a shared computer.
    <form action={signOut} onSubmit={clearDrafts}>
      <p className="text-mist mb-1 hidden text-sm break-words lg:block">{email}</p>
      <SubmitButton
        variant="onDark"
        pendingLabel="Signing out…"
        className="px-0 hover:bg-transparent"
      >
        Sign out
      </SubmitButton>
    </form>
  );
}
