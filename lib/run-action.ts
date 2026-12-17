import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ActionError, type ActionState } from "@/lib/action-state";
import { AuthorizationError } from "@/lib/auth";

/**
 * Wraps a Server Action body: expected failures (ActionError, AuthorizationError)
 * become an error state shown in the form; redirect()/notFound() pass through;
 * anything else is logged and shown as a generic message (no internals leak).
 */
export async function runAction<T>(fn: () => Promise<ActionState<T>>): Promise<ActionState<T>> {
  try {
    return await fn();
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ActionError || error instanceof AuthorizationError) {
      return { status: "error", message: error.message };
    }
    console.error("[action]", error);
    return { status: "error", message: "Terjadi kesalahan. Coba lagi beberapa saat lagi." };
  }
}
