import Link from "next/link";
import { BUSINESS } from "@/lib/business";

const links = [
  { href: "/privacy", label: "Privacy" },
  { href: "/refunds", label: "Refunds" },
  { href: "/consent", label: "Consent form" },
];

/** Who runs the site, and the pages that say what people can expect of us. */
export function LegalLinks() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-sm">
      <p className="leading-relaxed">
        Discovery Studio is run by {BUSINESS.name}, {BUSINESS.place}. Business name registration{" "}
        {BUSINESS.number}.
      </p>
      <nav aria-label="Policies" className="flex flex-wrap gap-x-6">
        {links.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
