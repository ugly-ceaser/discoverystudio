"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { deleteProject } from "./actions";

/** Asks first, because nobody can undo it. */
export function DeleteProject({ id, name, paid }: { id: string; name: string; paid: boolean }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    if (pending) return;
    setPending(true);
    setProblem(null);
    const status = await deleteProject(id).catch(() => "failed" as const);
    setPending(false);
    if (status === "deleted") {
      setAsking(false);
      toast.success(`${name} is deleted.`);
      // The button that had focus is gone with its project.
      document.getElementById("content")?.focus();
      return;
    }
    setProblem(
      status === "signed_out"
        ? "You’ve been signed out. Sign in again to delete it."
        : "We couldn’t delete it just now. Please try again.",
    );
  }

  return (
    <>
      <Button variant="quiet" onClick={() => setAsking(true)} aria-label={`Delete ${name}`}>
        Delete
      </Button>
      <Modal
        open={asking}
        onClose={() => {
          setAsking(false);
          setProblem(null);
        }}
        title="Delete this project?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" pending={pending} onClick={remove}>
              {pending ? "Deleting…" : "Delete for good"}
            </Button>
          </>
        }
      >
        <p className="leading-relaxed break-words">
          This deletes {name} with your idea, your answers and your document. We can’t bring them
          back.
        </p>
        {paid ? (
          <p className="mt-3 leading-relaxed font-medium">
            You paid for this one. Download your PDF first, because you can’t get it from us
            afterwards.
          </p>
        ) : null}
        <p role="alert" className="text-danger mt-3 font-medium empty:hidden">
          {problem}
        </p>
      </Modal>
    </>
  );
}
