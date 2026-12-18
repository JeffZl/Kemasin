import { ACTIONS, type Action, MODULES, type Module, ROLES, type Role } from "@/lib/permissions";

/** Roles whose rights the owner can change. The owner keeps every right, always. */
export const EDITABLE_ROLES = ROLES.filter((r) => r !== "owner");

export type PermissionKey = `${Role}:${Module}:${Action}`;
export const permissionKey = (role: Role, module: Module, action: Action): PermissionKey =>
  `${role}:${module}:${action}`;

/**
 * Turns the submitted checkboxes into rows to store. Any action on a module implies
 * seeing it, so `view` is added when another action is ticked; owner rows are always all.
 * Unknown keys are ignored.
 */
export function normalizeMatrix(keys: Iterable<string>) {
  const chosen = new Set(keys);
  const rows: { role: Role; module: Module; action: Action }[] = [];
  for (const role of ROLES) {
    for (const mod of MODULES) {
      const actions =
        role === "owner"
          ? [...ACTIONS]
          : ACTIONS.filter((a) => chosen.has(permissionKey(role, mod, a)));
      if (actions.length > 0 && !actions.includes("view")) actions.unshift("view");
      for (const action of actions) rows.push({ role, module: mod, action });
    }
  }
  return rows;
}
