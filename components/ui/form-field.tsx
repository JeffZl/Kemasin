"use client";

import type { ReactNode } from "react";
import { FieldError, fieldInvalid } from "@/components/ui/form";
import type { ActionState } from "@/lib/action-state";

/** Label + control + hint/error. The control must use id={field} and aria-describedby. */
export function Field({
  label,
  field,
  state,
  optional,
  hint,
  className,
  inputId = field,
  children,
}: {
  label: string;
  field: string;
  /** When the same field appears twice on a page; the control must use the same id. */
  inputId?: string;
  state: ActionState<unknown>;
  optional?: boolean;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={inputId} className="form-label">
        {label}
        {optional ? <span className="font-normal text-muted"> (opsional)</span> : null}
      </label>
      {children}
      {hint && !fieldInvalid(state, field) ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
      <FieldError state={state} name={field} id={`${inputId}-error`} />
    </div>
  );
}

export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 text-sm font-semibold text-foreground">{title}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Controlled form values. React resets uncontrolled fields after every form action,
 * which would wipe the user's input when the server rejects it.
 */
export function bindField<T extends Record<string, string>>(
  values: T,
  setValues: (update: (v: T) => T) => void,
  state: ActionState<unknown>,
) {
  return (field: keyof T & string) => ({
    id: field,
    name: field,
    value: values[field],
    onChange: (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [field]: e.target.value })),
    className: "form-input",
    "aria-invalid": fieldInvalid(state, field) || undefined,
    "aria-describedby": `${field}-error`,
  });
}
