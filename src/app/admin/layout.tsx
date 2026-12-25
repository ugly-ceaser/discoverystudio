import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SignOut } from "@/features/start/sign-out";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin | Discovery Studio" },
  robots: { index: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { email } = await requireAdmin();
  return (
    <AppShell
      nav={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/projects", label: "Projects" },
        { href: "/admin/clients", label: "Clients" },
        { href: "/admin/payments", label: "Payments" },
        { href: "/admin/price", label: "Price" },
        { href: "/admin/messages", label: "Messages" },
        { href: "/admin/quality", label: "AI quality" },
        { href: "/admin/log", label: "Admin log" },
        { href: "/projects", label: "Your own projects" },
      ]}
      navLabel="Admin"
      account={<SignOut email={email} />}
    >
      {children}
    </AppShell>
  );
}
