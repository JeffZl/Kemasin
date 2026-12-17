import { AppShell } from "@/components/layout/app-shell";
import { getAllowedModules, getSession } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/permissions";
import type { ShellData } from "@/lib/shell";

/** Null when signed out; the page itself redirects (requireUser / checkPageAccess). */
async function getShellData(): Promise<ShellData | null> {
  const session = await getSession();
  if (session.status !== "ok") return null;
  const { fullName, email, role } = session.user;
  return {
    user: { fullName, email, role, roleLabel: ROLE_LABELS[role] },
    allowedModules: await getAllowedModules(role),
  };
}

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  // Not awaited: the shell renders immediately and the menu streams in.
  return <AppShell shell={getShellData()}>{children}</AppShell>;
}
