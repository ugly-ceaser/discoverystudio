import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SignOut } from "@/features/start/sign-out";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = {
  title: { default: "Your projects", template: "%s | Discovery Studio" },
  robots: { index: false },
};

export default async function ProjectsLayout({ children }: { children: ReactNode }) {
  const { email, admin } = await requireUser();
  return (
    <AppShell
      nav={[
        { href: "/projects", label: "Your projects" },
        ...(admin ? [{ href: "/admin", label: "Admin" }] : []),
      ]}
      navLabel="Main"
      account={<SignOut email={email} />}
    >
      {children}
    </AppShell>
  );
}
