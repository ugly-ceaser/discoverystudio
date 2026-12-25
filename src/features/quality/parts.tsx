import Link from "next/link";
import { Badge, type Tone } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { STATUS_NAMES } from "./labels";
import type { TraceRow } from "./queries";
import type { Status } from "./score";

const views = [
  ["/admin/quality", "Numbers"],
  ["/admin/quality/traces", "Every piece of work"],
  ["/admin/quality/lab", "Test clients"],
] as const;

export function QualityNav({ current }: { current: (typeof views)[number][0] }) {
  return (
    <nav aria-label="AI quality" className="border-rule mb-8 flex flex-wrap gap-x-6 border-b">
      {views.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 items-center border-b-2 font-semibold",
            href === current ? "border-pine text-pine" : "text-muted border-transparent",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export const seconds = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`);
export const share = (part: number, whole: number) =>
  whole === 0 ? "–" : `${((part / whole) * 100).toFixed(part > 0 && part / whole < 0.1 ? 1 : 0)}%`;

const statusTones: Record<Status, Tone> = {
  PASSED: "confirmed",
  FAILED: "danger",
  NEEDS_HUMAN_REVIEW: "suggested",
  NOT_EVALUATED: "neutral",
};
export const StatusBadge = ({ status }: { status: Status }) => (
  <Badge tone={statusTones[status]}>{STATUS_NAMES[status]}</Badge>
);

export const TraceBadge = ({ status, broken }: Pick<TraceRow, "status" | "broken">) => (
  <span className="flex flex-wrap gap-1">
    {status === "ok" ? <Badge tone="confirmed">Fine</Badge> : null}
    {status === "fell_back" ? <Badge tone="suggested">Went on without AI</Badge> : null}
    {status === "failed" ? <Badge tone="danger">Failed</Badge> : null}
    {broken > 0 ? <Badge tone="danger">Broke a rule</Badge> : null}
  </span>
);

/** A few numbers side by side, each with what it was before. */
export function Facts({ facts }: { facts: { label: string; value: string; note?: string }[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-x-8 gap-y-6">
      {facts.map(({ label, value, note }) => (
        <div key={label}>
          <dt className="text-muted text-sm">{label}</dt>
          <dd className="text-pine mt-1 text-3xl font-bold">{value}</dd>
          {note ? <dd className="text-muted mt-1 text-sm">{note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
