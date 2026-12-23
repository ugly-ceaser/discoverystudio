import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/ui/submit-button";
import { DiscoveryWelcome } from "@/features/discovery/welcome";
import { projectFromStart } from "@/features/projects/queries";
import { openLink, sendNewLink } from "@/features/start/actions";
import { LinkPage } from "@/features/start/link-page";
import { SignInForm } from "@/features/start/sign-in-form";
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
      <LinkPage
        badge="tick"
        steps={[
          "Open the email from Discovery Studio.",
          "Use the button in it within 1 hour.",
          "Carry on from where you stopped.",
        ]}
      >
        <h1 className="text-4xl leading-tight sm:text-5xl">Check your email</h1>
        <p className="mt-4 text-lg leading-relaxed">
          We’ve sent a new link to the address you used before. If it isn’t there in a few minutes,
          check your spam folder.
        </p>
      </LinkPage>
    );
  }

  const title = "This link no longer works";
  const steps = [
    "We email you a new private link.",
    "Open it within 1 hour.",
    "Carry on from where you stopped.",
  ];
  // Without an idea in the address we don't know who to email, so ask.
  if (!startField) {
    return (
      <LinkPage badge="clock" steps={steps}>
        <SignInForm
          title={title}
          message="Private links work once and last for 1 hour. Enter the email you started with and we’ll send a new one."
        />
      </LinkPage>
    );
  }

  const messages: Record<string, string> = {
    limited: "You’ve asked for several links already. Check your inbox, or try again in an hour.",
    failed: "We couldn’t send a new link. Please try again.",
  };
  return (
    <LinkPage badge="clock" steps={steps}>
      <h1 className="text-4xl leading-tight sm:text-5xl">{title}</h1>
      <p className="mt-4 text-lg leading-relaxed">
        {(typeof result === "string" && messages[result]) ||
          "Private links work once and last for 1 hour. Anything you’ve saved is safe."}
      </p>
      <form action={sendNewLink} className="mt-8">
        {startField}
        <SubmitButton
          pendingLabel="Sending your link…"
          className="min-h-13 w-full px-8 text-base sm:w-auto"
        >
          Email me a new link
        </SubmitButton>
      </form>
    </LinkPage>
  );
}
