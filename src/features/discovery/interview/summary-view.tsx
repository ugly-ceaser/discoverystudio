import type { CSSProperties } from "react";
import type { Summary } from "./summary";

/** The product in a few plain paragraphs, one for each topic. */
export function SummaryView({ summary }: { summary: Summary }) {
  return (
    <>
      {summary.intro ? (
        <p className="text-pine max-w-4xl text-xl leading-snug font-medium break-words sm:text-2xl">
          {summary.intro}
        </p>
      ) : null}
      {/* Two columns on a wide screen keep the lines short enough to read. */}
      <div className="mt-10 max-w-prose gap-x-16 first:mt-0 2xl:max-w-none 2xl:columns-2">
        {summary.paragraphs.map(({ key, title, text }) => (
          <section key={key} className="mb-8 break-inside-avoid">
            <h2 className="text-base tracking-normal">{title}</h2>
            <p className="mt-1.5 text-lg leading-relaxed break-words">{text}</p>
          </section>
        ))}
      </div>
      <p className="text-muted mt-6 max-w-prose text-sm">
        We wrote this summary from what you told us. It isn’t your final document.
      </p>
    </>
  );
}

const lines = ["92%", "100%", "64%", "0", "88%", "96%", "72%"];

export function SummaryWaiting() {
  return (
    <div>
      <p role="status" className="text-pine text-xl font-medium sm:text-2xl">
        Writing a short summary of your product
      </p>
      <div aria-hidden className="mt-8 grid max-w-prose gap-4">
        {lines.map((width, index) => (
          <span
            key={index}
            className="draft-line bg-rule block h-3 rounded-sm"
            style={{ width, "--at": `${index * 140}ms` } as CSSProperties}
          />
        ))}
      </div>
    </div>
  );
}
