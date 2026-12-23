import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SubmitButton } from "@/components/ui/submit-button";
import { signOut } from "@/features/start/actions";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = {
  title: { default: "Your projects", template: "%s | Discovery Studio" },
  robots: { index: false },
};

export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  const { email } = await requireUser();
  return (
    <AppShell
      nav={[{ href: "/projects", label: "Your projects" }]}
      navLabel="Main"
      account={
        <form action={signOut}>
          <p className="text-mist mb-1 hidden text-sm break-words lg:block">{email}</p>
          <SubmitButton
            variant="onDark"
            pendingLabel="Signing out…"
            className="px-0 hover:bg-transparent"
          >
            Sign out
          </SubmitButton>
        </form>
      }
    >
      {children}
    </AppShell>
  );
}
