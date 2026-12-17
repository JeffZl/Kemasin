import { ROLES, type Role } from "@/lib/permissions";

/**
 * Who may manage which staff account. Applied on the server in every staff action;
 * the UI uses the same functions to hide what isn't allowed.
 */

type Actor = { id: string; role: Role };
type Target = { id: string; role: Role };

/** Roles the actor may give to an account. Only owners can create or promote owners. */
export function assignableRoles(actorRole: Role): Role[] {
  return actorRole === "owner" ? [...ROLES] : ROLES.filter((r) => r !== "owner");
}

/** Owners' accounts can only be changed by owners. */
export function canManage(actor: Actor, target: Target): boolean {
  return target.role !== "owner" || actor.role === "owner";
}

export type StaffChange = "edit" | "role" | "deactivate" | "reset-password";

/** null when allowed, otherwise the reason (Indonesian, shown to the user). */
export function staffChangeError(
  actor: Actor,
  target: Target,
  change: StaffChange,
  newRole?: Role,
): string | null {
  if (!canManage(actor, target)) return "Hanya owner yang dapat mengubah akun owner.";
  const self = actor.id === target.id;
  if (self && change === "deactivate") return "Anda tidak dapat menonaktifkan akun sendiri.";
  if (self && change === "reset-password") {
    return "Gunakan menu Ganti password untuk akun Anda sendiri.";
  }
  if (change === "role" && newRole && newRole !== target.role) {
    if (self) return "Anda tidak dapat mengubah role akun sendiri.";
    if (!assignableRoles(actor.role).includes(newRole)) {
      return "Anda tidak dapat memberikan role tersebut.";
    }
  }
  return null;
}
