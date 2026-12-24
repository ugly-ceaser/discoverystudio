"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Thinking } from "./thinking";

/** Goes inside the form that starts discovery. Shows the idea being read for the first question. */
export function ReadingIdea({ idea }: { idea: string }) {
  const { pending } = useFormStatus();
  return pending ? <AfterAMoment idea={idea} /> : null;
}

/** A quick reply should not flash another screen. */
function AfterAMoment({ idea }: { idea: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return shown ? (
    <div className="mt-10">
      <Thinking as="h3" reading="Reading your idea" answer={{ text: idea, chosen: [] }} />
    </div>
  ) : null;
}
