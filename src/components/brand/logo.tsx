import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-8 shrink-0", className)}>
      <path fill="currentColor" d="M8 4h24a24 24 0 0 1 0 48L20 62V52H8z" />
      <path className="fill-highlight" d="M19 23h23v10H19z" />
    </svg>
  );
}

export function Logo({ reversed = false, className }: { reversed?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-xl font-bold tracking-tight",
        reversed ? "text-white" : "text-pine",
        className,
      )}
    >
      <LogoMark />
      discovery studio
    </span>
  );
}
