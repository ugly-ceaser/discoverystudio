import { splitEvidence } from "@/lib/evidence-text";

/** The client's original words, with the part that supports a requirement highlighted. */
export function Evidence({ text, start, end }: { text: string; start: number; end: number }) {
  const parts = splitEvidence(text, start, end);
  return (
    <figure className="bg-mist rounded-md p-5">
      <figcaption className="text-muted mb-2 text-sm">Client’s original answer</figcaption>
      <blockquote className="text-lg leading-relaxed whitespace-pre-wrap">
        {parts ? (
          <>
            {parts.before}
            <mark className="bg-highlight text-ink box-decoration-clone px-0.5">{parts.match}</mark>
            {parts.after}
          </>
        ) : (
          text
        )}
      </blockquote>
    </figure>
  );
}
