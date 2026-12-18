import type { ReactNode } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { type SettingsSection, SettingsNav } from "@/components/settings/settings-nav";
import { type CurrentUser, checkPageAccess, hasPermission } from "@/lib/auth";

/**
 * Checks access to Pengaturan, draws the section tabs, and hands the section whether
 * the user may change it.
 */
export async function SettingsSectionPage({
  active,
  children,
}: {
  active: SettingsSection;
  children: (ctx: { user: CurrentUser; canEdit: boolean }) => Promise<ReactNode> | ReactNode;
}) {
  const { user, allowed } = await checkPageAccess("pengaturan");
  if (!allowed) return <AccessDenied what="Pengaturan" />;
  const canEdit = await hasPermission(user.role, "pengaturan", "edit");
  return (
    <>
      <SettingsNav active={active} showPermissions={user.role === "owner"} />
      {await children({ user, canEdit })}
    </>
  );
}
