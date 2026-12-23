import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

/** Full-page message for errors and missing pages. */
export function MessagePage({
  title,
  message,
  actions,
}: {
  title: string;
  message: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col px-6 py-8 sm:px-12">
      <Logo />
      <div className="my-auto max-w-xl py-16">
        <h1 className="text-4xl">{title}</h1>
        <div className="text-muted mt-4 text-lg">{message}</div>
        <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
      </div>
    </main>
  );
}
