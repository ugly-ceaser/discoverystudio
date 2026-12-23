"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

/** For forms that post straight to a server action. Shows that it is working. */
export function SubmitButton({
  pendingLabel,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "pending" | "type"> & { pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      {...props}
      type="submit"
      pending={pending}
      // A second click would use a one-time link twice.
      onClick={(event) => pending && event.preventDefault()}
    >
      {pending ? pendingLabel : children}
    </Button>
  );
}
