"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkHint } from "@/components/ui/link-hint";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string };

export function NavLinks({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="px-3 pb-3">
      <ul className="flex flex-wrap gap-1 lg:flex-col">
        {items.map(({ href, label: text }) => {
          const current = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center overflow-hidden rounded-md px-3 text-sm font-medium",
                  current ? "text-pine bg-white" : "text-mist hover:bg-white/10",
                )}
              >
                {text}
                <LinkHint />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
