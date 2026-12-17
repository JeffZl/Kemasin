import type { Role } from "./permissions";

/**
 * TEMPORARY (Phase 1): there is no login yet, so everyone is treated as owner.
 * Phase 3 replaces this with the role of the signed-in Supabase user.
 */
export async function getCurrentRole(): Promise<Role> {
  return "owner";
}
