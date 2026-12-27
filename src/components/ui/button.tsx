import Link from "next/link";
import type { ComponentProps } from "react";
import { LinkHint } from "./link-hint";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "quiet" | "onDark" | "danger";

const variants: Record<Variant, string> = {
  primary: "bg-pine text-white hover:bg-pine-deep",
  secondary: "border border-control bg-white text-pine hover:bg-mist",
  quiet: "text-pine hover:bg-mist",
  onDark: "text-white underline underline-offset-4 hover:bg-white/10",
  danger: "bg-danger text-white hover:brightness-90",
};

export function buttonClasses(variant: Variant = "primary", className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold transition active:scale-[0.97] aria-busy:cursor-progress aria-busy:active:scale-100 motion-reduce:active:scale-100 motion-reduce:active:brightness-90 disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:not-aria-busy:cursor-not-allowed aria-disabled:not-aria-busy:opacity-60",
    variants[variant],
    className,
  );
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; pending?: boolean };

export function Button({
  variant,
  pending = false,
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      // Not `disabled`, which would drop keyboard focus while it works.
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      className={buttonClasses(variant, className)}
      {...props}
    >
      {pending ? <span aria-hidden className="spinner" /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return (
    <Link className={buttonClasses(variant, cn("relative overflow-hidden", className))} {...props}>
      {children}
      <LinkHint />
    </Link>
  );
}
