import type { Metadata } from "next";
import { MessagePage } from "@/components/errors/message-page";
import { Button, ButtonLink } from "@/components/ui/button";
import { openStart } from "@/features/start/actions";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false },
  // The address holds a one-time token.
  referrer: "no-referrer",
};

export default async function ConfirmPage({ searchParams }: PageProps<"/start/confirm">) {
  const { start, token } = await searchParams;

  if (typeof start !== "string" || typeof token !== "string") {
    return (
      <MessagePage
        title="This link no longer works"
        message="Private links work once and last for 1 hour. Start again and we’ll email you a new one."
        actions={<ButtonLink href="/#idea">Get a new link</ButtonLink>}
      />
    );
  }

  return (
    <MessagePage
      title="Confirm your email"
      message="Continue to confirm this is your address and open your discovery."
      actions={
        <form action={openStart}>
          <input type="hidden" name="start" value={start} />
          <input type="hidden" name="token" value={token} />
          <Button type="submit">Continue</Button>
        </form>
      }
    />
  );
}
