"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import type { MoveResult } from "../actions";
import { MoveProblem } from "../move-problem";
import { reopenTopic } from "./actions";
import { findCategory } from "./categories";
import type { LoadedInterview } from "./queries";

/** Topics we left out because of something the client said, with a way to bring each one back. */
export function LeftOut({ project, skips }: { project: string; skips: LoadedInterview["skips"] }) {
  const router = useRouter();
  const [result, setResult] = useState<MoveResult | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (skips.length === 0 && !result) return null;

  function reopen(category: string) {
    if (pending) return;
    setWorking(category);
    setResult(null);
    startTransition(async () => {
      const next = await reopenTopic(project, { category }).catch(
        () => ({ status: "failed" }) as const,
      );
      startTransition(() => {
        setResult(next);
        router.refresh();
      });
    });
  }

  return (
    <Panel
      title="Topics we left out"
      description="We think these don’t apply to your project. Bring back any that do."
    >
      <ul className="divide-rule divide-y">
        {skips.map(({ category, reason, kind, quote }) => (
          <li key={category} className="flex flex-wrap items-start justify-between gap-x-6 py-5">
            <div className="max-w-2xl min-w-0 flex-1 basis-64">
              <h3 id={`left-${category}`} className="text-pine font-semibold">
                {findCategory(category)?.title}
              </h3>
              <p className="mt-1 leading-relaxed break-words">{reason}</p>
              <p className="mt-1 leading-relaxed break-words">
                <span className="text-muted">
                  {kind === "written" ? "You wrote:" : "You chose:"}
                </span>{" "}
                {kind === "written" ? <mark className="marker">{quote}</mark> : quote}
              </p>
            </div>
            <Button
              variant="secondary"
              pending={pending && working === category}
              onClick={() => reopen(category)}
              aria-describedby={`left-${category}`}
            >
              Discuss this topic
            </Button>
          </li>
        ))}
      </ul>
      {result?.status === "ok" ? (
        <p role="status" className="mt-3">
          We’ll ask you about that topic too.
        </p>
      ) : null}
      <MoveProblem result={result} />
    </Panel>
  );
}
