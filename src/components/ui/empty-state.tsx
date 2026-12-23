import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="bg-mist rounded-md px-6 py-10">
      <p className="text-pine font-semibold">{title}</p>
      <p className="text-muted mt-1 max-w-prose text-sm">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
