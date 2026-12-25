import type { CSSProperties } from "react";
import { LogoMark } from "@/components/brand/logo";
import { exampleAnswer, exampleItems } from "@/features/landing/example";

/** Waits this long after the page opens before it animates. */
const at = (ms: number) => ({ "--at": `${ms}ms` }) as CSSProperties;

const requirements = exampleItems.filter((item) => item.quote !== null);

/** The answer cut up so that every quote can be highlighted. */
function answerParts() {
  let rest = exampleAnswer;
  const parts = requirements.map(({ quote }) => {
    const [before = ""] = rest.split(quote!, 1);
    rest = rest.slice(before.length + quote!.length);
    return { before, quote: quote! };
  });
  return { parts, rest };
}

/** An answer is highlighted, then becomes requirements in a PRD. Plays once. */
export function WordsToPrd() {
  const { parts, rest } = answerParts();
  return (
    <figure className="mx-auto w-full max-w-md">
      <figcaption data-sky className="mb-5 text-lg font-semibold text-white">
        Your words become your Product Blueprint
      </figcaption>
      {/* The speech bubble from the logo. */}
      <div className="focus-in relative mr-6 rounded-r-[3.5rem] bg-white py-7 pr-10 pl-6 sm:mr-10">
        <p className="mb-2 text-sm">Example answer from a delivery company</p>
        <blockquote className="text-lg leading-[1.6] font-medium">
          {parts.map((part, index) => (
            <span key={part.quote}>
              {part.before}
              <mark className="marker text-ink" style={at(900 + index * 1900)}>
                {part.quote}
              </mark>
            </span>
          ))}
          {rest}
        </blockquote>
        <svg viewBox="0 0 12 10" aria-hidden className="absolute top-full left-10 w-9 fill-white">
          <path d="M0 0h12L0 10z" />
        </svg>
      </div>

      <div
        data-sun
        className="sheet-in shadow-pine/25 relative mt-14 ml-6 rounded-md bg-white p-6 shadow-2xl sm:ml-16 sm:p-7"
      >
        <p className="flex items-center gap-2 font-bold">
          <LogoMark className="size-5" />
          Product Blueprint
        </p>
        <ul className="mt-5 space-y-4">
          {requirements.map((item, index) => (
            <li
              key={item.statement}
              className="write-in flex items-start gap-3"
              style={at(1500 + index * 1900)}
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden
                className="mt-0.5 size-5 shrink-0"
                fill="none"
                stroke="white"
                strokeWidth="3"
              >
                <circle cx="12" cy="12" r="12" className="fill-pine" stroke="none" />
                <path d="m6.5 12.5 3.8 3.8L17.5 9" />
              </svg>
              <span className="leading-snug font-semibold text-balance">{item.statement}</span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
