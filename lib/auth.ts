import "server-only";
import { cacheLife, cacheTag, io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { MODULES, type Action, type Module, type Role } from "@/lib/permissions";
import { LOGIN_PATH } from "@/lib/routes";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Data Access Layer for the current user. Every page and Server Action goes
 * through here; proxy.ts only does optimistic redirects.
 */

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  mustChangePassword: boolean;
};

type SessionResult =
  { status: "anonymous" } | { status: "inactive" } | { status: "ok"; user: CurrentUser };

/** Verifies the session JWT and loads the profile. Deduplicated per request. */
export const getSession = cache(async (): Promise<SessionResult> => {
  // Everything below is per-request I/O: getClaims() checks the token expiry with
  // Date.now(), which Cache Components rejects during prerendering. io() suspends
  // there and resolves immediately during a real request.
  await io();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string") return { status: "anonymous" };

  const profile = await db.profile.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
    },
  });
  if (!profile || !profile.isActive) return { status: "inactive" };

  return {
    status: "ok",
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      role: profile.role,
      mustChangePassword: profile.mustChangePassword,
    },
  };
});

/**
 * The signed-in user for a page. Redirects to /login when signed out, signs out
 * deactivated accounts, and forces a password change when required.
 */
export async function requireUser(options: { allowPasswordChange?: boolean } = {}) {
  const session = await getSession();
  if (session.status === "anonymous") redirect(LOGIN_PATH);
  // A route handler clears the cookies (Server Components can't).
  if (session.status === "inactive") redirect("/logout?reason=nonaktif");
  if (session.user.mustChangePassword && !options.allowPasswordChange) {
    redirect("/ganti-password");
  }
  return session.user;
}

// ---------------------------------------------------------------------------
// Permissions (RolePermission table, seeded from lib/permissions.ts)
// ---------------------------------------------------------------------------

export const PERMISSIONS_TAG = "role-permissions";

/** Cached on the server; call updateTag(PERMISSIONS_TAG) after editing permissions. */
async function getRolePermissions(role: Role): Promise<string[]> {
  "use cache";
  cacheTag(PERMISSIONS_TAG);
  cacheLife("minutes");
  const rows = await db.rolePermission.findMany({
    where: { role },
    select: { module: true, action: true },
  });
  return rows.map((r) => `${r.module}:${r.action}`);
}

export async function hasPermission(
  role: Role,
  module: Module,
  action: Action = "view",
): Promise<boolean> {
  return (await getRolePermissions(role)).includes(`${module}:${action}`);
}

/** Modules the role may view, in menu order. */
export async function getAllowedModules(role: Role): Promise<Module[]> {
  const permissions = await getRolePermissions(role);
  return MODULES.filter((m) => permissions.includes(`${m}:view`));
}

/** For pages: the user plus whether they may open this module. */
export async function checkPageAccess(module: Module, action: Action = "view") {
  const user = await requireUser();
  return { user, allowed: await hasPermission(user.role, module, action) };
}

// ---------------------------------------------------------------------------
// Server Actions
// ---------------------------------------------------------------------------

export class AuthorizationError extends Error {}

/**
 * For Server Actions: re-verifies the session and the permission on every call.
 * Throws AuthorizationError; wrap the action body with `runAction` (lib/run-action.ts).
 */
export async function authorize(module: Module, action: Action): Promise<CurrentUser> {
  const session = await getSession();
  if (session.status !== "ok") {
    throw new AuthorizationError("Sesi Anda berakhir. Silakan masuk kembali.");
  }
  if (session.user.mustChangePassword) {
    throw new AuthorizationError("Ganti password Anda terlebih dahulu.");
  }
  if (!(await hasPermission(session.user.role, module, action))) {
    throw new AuthorizationError("Anda tidak memiliki akses untuk tindakan ini.");
  }
  return session.user;
}
