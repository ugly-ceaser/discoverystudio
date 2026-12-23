"use client";

import { useState } from "react";
import { splitEvidence } from "@/lib/evidence-text";
import { cn } from "@/lib/utils";
import { exampleAnswer, exampleItems } from "./example";

/** Select a requirement to see the client's words behind it. */
export function EvidenceDemo() {
  const [selected, setSelected] = useState(0);
  const quote = exampleItems[selected]?.quote ?? null;
  const start = quote ? exampleAnswer.indexOf(quote) : -1;
  const parts = quote ? splitEvidence(exampleAnswer, start, start + quote.length) : null;

  return (
    <div className="grid gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
      <figure className="focus-on-scroll">
        <figcaption className="text-muted mb-4">Example answer from a delivery company</figcaption>
        <blockquote className="text-ink text-2xl leading-[1.55] font-medium tracking-tight sm:text-3xl sm:leading-[1.55]">
          {parts ? (
            <>
              {parts.before}
              <mark key={selected} className="marker text-ink">
                {parts.match}
              </mark>
              {parts.after}
            </>
          ) : (
            exampleAnswer
          )}
        </blockquote>
      </figure>

      <div>
        <p className="text-muted mb-2">Select one to see where it came from</p>
        <ul className="border-rule border-t">
          {exampleItems.map((item, index) => {
            const active = index === selected;
            return (
              <li key={item.statement} className="border-rule border-b">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelected(index)}
                  className="group flex w-full items-start gap-4 py-5 text-left"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1.5 size-3.5 shrink-0 rounded-full border-2 transition-colors",
                      item.quote ? "border-pine" : "border-pine border-dashed",
                      active && "bg-pine",
                    )}
                  />
                  <span>
                    <span className="block text-lg leading-snug font-semibold group-hover:underline group-hover:underline-offset-4">
                      {item.statement}
                    </span>
                    <span className="mt-1 block text-sm">
                      {item.quote ? "From the client" : "Suggested by AI"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className="mt-5 min-h-12">
          {quote
            ? "The highlighted words support this requirement."
            : "The client never said this, so it stays a suggestion until they accept it."}
        </p>
      </div>
    </div>
  );
}
