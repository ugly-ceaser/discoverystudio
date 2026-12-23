import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MessagePage } from "@/components/errors/message-page";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { DiscoveryWelcome } from "@/features/discovery/welcome";
import { projectFromStart } from "@/features/projects/queries";
import { openLink, sendNewLink } from "@/features/start/actions";
import { currentUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Open your private link",
  robots: { index: false },
  // The address holds a one-time token.
  referrer: "no-referrer",
};

export default async function ConfirmPage({ searchParams }: PageProps<"/start/confirm">) {
  const { start, token, result } = await searchParams;
  const startField =
    typeof start === "string" ? <input type="hidden" name="start" value={start} /> : null;

  if (typeof token === "string") {
    // Already signed in and already opened: nothing left to confirm.
    const user = typeof start === "string" ? await currentUser() : null;
    const project = user && (await projectFromStart(user.supabase, start as string));
    if (project) redirect(`/projects/${project}`);
    return (
      <DiscoveryWelcome
        // Sign-in links carry no idea: these clients have seen the introduction.
        returning={!startField}
        action={openLink}
        fields={
          <>
            {startField}
            <input type="hidden" name="token" value={token} />
          </>
        }
      />
    );
  }

  if (result === "sent") {
    return (
      <MessagePage
        title="Check your email"
        message="We’ve sent a new link to the address you used before. It works for 1 hour."
        actions={
          <ButtonLink href="/" variant="secondary">
            Go to home page
          </ButtonLink>
        }
      />
    );
  }

  const messages: Record<string, string> = {
    limited: "You’ve asked for several links already. Check your inbox, or try again in an hour.",
    failed: "We couldn’t send a new link. Please try again.",
  };
  return (
    <MessagePage
      title="This link no longer works"
      message={
        (typeof result === "string" && messages[result]) ||
        "Private links work once and last for 1 hour. Anything you’ve saved is safe."
      }
      actions={
        startField ? (
          <form action={sendNewLink}>
            {startField}
            <SubmitButton pendingLabel="Sending your link…">Email me a new link</SubmitButton>
          </form>
        ) : (
          <ButtonLink href="/sign-in">Get a new link</ButtonLink>
        )
      }
    />
  );
}
