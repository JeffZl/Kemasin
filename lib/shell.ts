import type { Module, Role } from "@/lib/permissions";

/** What the dashboard shell (sidebar + navbar) needs about the signed-in user. */
export type ShellData = {
  user: { fullName: string; email: string; role: Role; roleLabel: string };
  allowedModules: Module[];
};

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}
