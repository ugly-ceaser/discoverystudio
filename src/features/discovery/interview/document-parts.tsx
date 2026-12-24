"use client";

import { Button } from "@/components/ui/button";
import { MoveProblem } from "../move-problem";
import { approveDocument } from "./document-actions";
import { focusOn, useChange } from "./use-change";

export function ApproveDocument({
  project,
  approval,
  fingerprint,
}: {
  project: string;
  approval: string;
  fingerprint: string;
}) {
  const { change, result, busy } = useChange();
  return (
    <>
      <Button
        pending={busy("approve")}
        className="mt-4 min-h-13 w-full px-8 text-base"
        onClick={() =>
          change(
            "approve",
            () => approveDocument(project, { approval, fingerprint }),
            () => focusOn("approval"),
          )
        }
      >
        Approve this document
      </Button>
      <MoveProblem result={result} />
    </>
  );
}
