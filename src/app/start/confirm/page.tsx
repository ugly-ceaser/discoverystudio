import type { Metadata } from "next";
import { MessagePage } from "@/components/errors/message-page";
import { Button, ButtonLink } from "@/components/ui/button";
import { openLink, sendNewLink } from "@/features/start/actions";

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
    return (
      <MessagePage
        title="Continue your discovery"
        message="This confirms it’s you and opens your project."
        actions={
          <form action={openLink}>
            {startField}
            <input type="hidden" name="token" value={token} />
            <Button type="submit">Continue</Button>
          </form>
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
            <Button type="submit">Email me a new link</Button>
          </form>
        ) : (
          <ButtonLink href="/sign-in">Get a new link</ButtonLink>
        )
      }
    />
  );
}
