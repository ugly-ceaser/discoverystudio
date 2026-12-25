"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkHint } from "@/components/ui/link-hint";
import { cn } from "@/lib/utils";
import type { NavItem } from "./nav-links";

export function PublicNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      <ul className="-mx-3 flex flex-wrap gap-1">
        {items.map(({ href, label }) => {
          const current = pathname === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center overflow-hidden rounded-md px-3 text-sm font-semibold",
                  current ? "text-pine bg-white" : "text-white hover:bg-white/10",
                )}
              >
                {label}
                <LinkHint />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
