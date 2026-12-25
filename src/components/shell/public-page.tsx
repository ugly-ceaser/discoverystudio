import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { getMember } from "@/server/visit";
import { LegalLinks } from "./legal-links";
import { PublicNav } from "./public-nav";

/** Public pages other than the landing page: the menu, then content. */
export async function PublicPage({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const member = await getMember();
  const help = { href: "/contact", label: "Ask a question" };
  const items = member
    ? [
        { href: "/projects", label: "Your projects" },
        help,
        ...(member.admin ? [{ href: "/admin", label: "Admin" }] : []),
      ]
    : [{ href: "/", label: "Home" }, help, { href: "/sign-in", label: "Sign in" }];
  return (
    <div className={cn("three-colors min-h-svh", className)}>
      <header className="on-pine bg-pine text-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-4 sm:px-10">
          <Link href="/" aria-label="Discovery Studio home">
            <Logo reversed />
          </Link>
          <PublicNav items={items} />
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-10">
        {children}
        <footer className="border-rule border-t py-6">
          <LegalLinks />
        </footer>
      </div>
    </div>
  );
}
