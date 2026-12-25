import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { LegalLinks } from "./legal-links";
import { cn } from "@/lib/utils";

/** Public pages other than the landing page: logo, then content. */
export function PublicPage({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("three-colors min-h-svh", className)}>
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-10">
        <header className="py-6">
          <Link href="/" aria-label="Discovery Studio home">
            <Logo />
          </Link>
        </header>
        {children}
        <footer className="border-rule border-t py-6">
          <LegalLinks />
        </footer>
      </div>
    </div>
  );
}
