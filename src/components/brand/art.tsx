import { cn } from "@/lib/utils";

/** Illustrations drawn from the two shapes in the logo: the speech bubble and the highlight. */
type ArtProps = { className?: string };

export function AnswerArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 108 108" aria-hidden className={cn("size-28", className)}>
      <path className="fill-pine" d="M12 8h44a38 38 0 0 1 0 76H44L26 102V84H12z" />
      <path className="fill-white" d="M26 30h40v7H26z" />
      <path className="grow-on-scroll fill-highlight" d="M26 47h46v12H26z" />
    </svg>
  );
}

export function CheckedPageArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 108 108" aria-hidden className={cn("size-28", className)}>
      <path className="fill-pine" d="M18 6h64v92H18z" />
      <path className="grow-on-scroll fill-highlight" d="M30 24h40v12H30z" />
      <path className="fill-white" d="M30 46h40v6H30zM30 60h28v6H30z" />
      <circle className="fill-highlight" cx="82" cy="84" r="17" />
      <path
        className="tick-on-scroll stroke-pine"
        d="m73.5 84.5 6 6 11-12"
        pathLength="1"
        fill="none"
        strokeWidth="5"
      />
    </svg>
  );
}

export function LetterArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 108 108" aria-hidden className={cn("size-28", className)}>
      <g className="rise-on-scroll">
        <path className="fill-white" d="M26 10h56v66H26z" />
        <path className="fill-pine" d="M36 35h24v6H36z" />
        <path className="fill-highlight" d="M36 20h36v9H36z" />
      </g>
      <path className="fill-pine" d="M8 46l46 30 46-30v54H8z" />
    </svg>
  );
}

/** An app screen with one action picked out. */
export function ScreenArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 108 108" aria-hidden className={cn("size-28", className)}>
      <path className="fill-pine" d="M6 14h96v80H6z" />
      <path className="fill-white" d="M18 26h10v6H18zM18 44h30v34H18zM58 44h32v7H58zM58 57h22v7H58z" />
      <path className="grow-on-scroll fill-highlight" d="M58 70h32v12H58z" />
    </svg>
  );
}

/** A ranked list: the first thing stands out. */
export function PrioritiesArt({ className }: ArtProps) {
  return (
    <svg viewBox="0 0 108 108" aria-hidden className={cn("size-28", className)}>
      <path className="grow-on-scroll fill-highlight" d="M6 14h96v24H6z" />
      <path className="fill-pine" d="M6 44h70v22H6zM6 72h44v22H6z" />
    </svg>
  );
}

/** A large envelope for the sunrise. The badge says what happened to the link. */
export function EnvelopeArt({ badge, className }: ArtProps & { badge: "clock" | "tick" }) {
  return (
    <svg viewBox="0 0 320 270" aria-hidden className={cn("w-full overflow-visible", className)}>
      <g className="sheet-in">
        <path className="fill-white" d="M58 10h204v190H58z" />
        <path className="fill-pine" d="M84 72h112v10H84zM84 94h84v10H84z" />
        <path className="write-in fill-highlight" d="M84 36h140v20H84z" />
      </g>
      <path className="fill-pine" d="M20 100l140 92 140-92v160H20z" />
      <circle className="fill-white" cx="276" cy="226" r="46" />
      <circle className="fill-highlight" cx="276" cy="226" r="38" />
      <g className="stroke-pine" fill="none" strokeWidth="7">
        {badge === "clock" ? (
          <>
            <path d="M276 226h17" />
            <path className="clock-hand" d="M276 229.5V201" />
          </>
        ) : (
          <path className="tick-in" d="m258 227 12 12 24-26" pathLength="1" />
        )}
      </g>
    </svg>
  );
}
