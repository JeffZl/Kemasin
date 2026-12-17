import { AppShell } from "@/components/layout/app-shell";
import { getCurrentRole } from "@/lib/auth";
import { ROLE_LABELS, getViewableModules } from "@/lib/permissions";

export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const role = await getCurrentRole();

  return (
    <AppShell allowedModules={getViewableModules(role)} roleLabel={ROLE_LABELS[role]}>
      {children}
    </AppShell>
  );
}
