import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { NavLinks, type NavItem } from "./nav-links";

/** Shared frame for the client and admin areas. */
export function AppShell({
  nav,
  navLabel,
  account,
  children,
}: {
  nav: NavItem[];
  navLabel: string;
  account?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <a
        href="#content"
        className="bg-pine sr-only z-50 rounded-md px-4 py-3 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="on-pine bg-pine text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center justify-between gap-4 px-5 py-4 lg:py-6">
          <Link href="/" aria-label="Discovery Studio home">
            <Logo reversed />
          </Link>
          <div className="lg:hidden">{account}</div>
        </div>
        <NavLinks items={nav} label={navLabel} />
        <div className="mt-auto hidden px-5 py-5 lg:block">{account}</div>
      </header>
      {/* A page with data-fill lays out the whole area itself, up to the window's edges. */}
      <main
        id="content"
        tabIndex={-1}
        className="min-w-0 px-5 py-8 outline-none has-data-fill:p-0 sm:px-8 lg:px-12"
      >
        <div className="max-w-5xl has-data-fill:max-w-none">{children}</div>
      </main>
    </div>
  );
}
