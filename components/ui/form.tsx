"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

/** Field-level errors from an ActionState, linked to the input via `id`. */
export function FieldError({
  state,
  name,
  id,
}: {
  state: ActionState<unknown>;
  name: string;
  id?: string;
}) {
  const errors = state.status === "error" ? state.fieldErrors?.[name] : undefined;
  if (!errors?.length) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-danger-text">
      {errors[0]}
    </p>
  );
}

export function fieldInvalid(state: ActionState<unknown>, name: string): boolean {
  return state.status === "error" && Boolean(state.fieldErrors?.[name]?.length);
}

/** The form-level message (error or success) from an ActionState. */
export function FormMessage({ state }: { state: ActionState<unknown> }) {
  if (state.status === "idle" || !state.message) return null;
  const error = state.status === "error";
  return (
    <div
      role={error ? "alert" : "status"}
      className={cn(
        "rounded-lg px-3 py-2.5 text-sm",
        error ? "bg-danger-soft text-danger-text" : "bg-success-soft text-success-text",
      )}
    >
      {state.message}
    </div>
  );
}

const VARIANTS = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-danger",
  ghost: "btn-ghost",
} as const;

export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  className,
  disabled,
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: keyof typeof VARIANTS;
  className?: string;
  /** Extra reason to block submitting, e.g. a file still being prepared. */
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={cn("btn", VARIANTS[variant], className)}
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {pending ? (pendingText ?? children) : children}
    </button>
  );
}
