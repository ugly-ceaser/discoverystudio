"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { setTeamAccess } from "./actions";

export function TeamAccessButton({ project, open }: { project: string; open: boolean }) {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function change() {
    if (pending) return;
    setPending(true);
    setProblem(null);
    const status = await setTeamAccess(project, !open).catch(() => "failed" as const);
    setPending(false);
    if (status === "saved") return;
    setProblem(
      status === "signed_out"
        ? "You’ve been signed out. Sign in again to change this."
        : "We couldn’t change this just now. Please try again.",
    );
  }

  return (
    <>
      <Button variant="secondary" pending={pending} onClick={change} className="mt-3">
        {open ? "Make it private again" : "Let the team see this project"}
      </Button>
      <p role="alert" className="text-danger mt-2 text-sm font-medium empty:hidden">
        {problem}
      </p>
    </>
  );
}
