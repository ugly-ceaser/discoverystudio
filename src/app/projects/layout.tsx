import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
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
          <button
            type="submit"
            className="min-h-11 text-sm font-semibold underline underline-offset-4"
          >
            Sign out
          </button>
        </form>
      }
    >
      {children}
    </AppShell>
  );
}
