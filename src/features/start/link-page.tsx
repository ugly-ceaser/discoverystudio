import type { ReactNode } from "react";
import { EnvelopeArt } from "@/components/brand/art";
import { SplitPage } from "@/components/shell/split-page";

/** What people see when a private link cannot be used, or a new one was sent. */
export function LinkPage({
  badge,
  steps,
  children,
}: {
  badge: "clock" | "tick";
  steps: string[];
  children: ReactNode;
}) {
  return (
    <SplitPage
      picture={
        <div className="mx-auto w-full max-w-sm">
          <p data-sky className="mb-16 text-lg font-semibold text-balance text-white lg:mb-24">
            {badge === "clock" ? "Links expire. Your work doesn’t." : "Your new link is on its way"}
          </p>
          <div data-sun>
            <EnvelopeArt badge={badge} />
          </div>
        </div>
      }
    >
      {children}
      <h2 className="border-pine mt-12 border-t-2 pt-5 text-xl">What happens next</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6 text-lg leading-relaxed marker:font-bold">
        {steps.map((step) => (
          <li key={step} className="pl-1">
            {step}
          </li>
        ))}
      </ol>
    </SplitPage>
  );
}
