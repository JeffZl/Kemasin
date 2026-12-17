import { z } from "zod";

/** Result of a form Server Action, used with useActionState. */
export type ActionState<T = undefined> =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string[]> }
  | { status: "success"; message?: string; data?: T };

export const IDLE: ActionState<never> = { status: "idle" };

/** Turns a zod error into field errors plus a summary message. */
export function validationError(error: z.ZodError): ActionState<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { status: "error", message: "Periksa kembali isian formulir.", fieldErrors };
}

/** Thrown inside actions for expected, user-facing failures. */
export class ActionError extends Error {}
