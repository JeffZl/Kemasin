import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PermissionMatrix } from "@/components/settings/permission-matrix";
import { SettingsSectionPage } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { NAV_GROUPS } from "@/lib/navigation";
import { permissionKey } from "@/lib/permission-matrix";

export const metadata: Metadata = { title: "Hak akses" };

export default function PermissionsPage() {
  return (
    <>
      <PageHeader
        title="Pengaturan"
        subtitle="Pengaturan aplikasi, perusahaan, pajak, dan staff."
      />
      <Suspense fallback={<TableSkeleton />}>
        <SettingsSectionPage active="hak-akses">
          {async ({ user }) => {
            if (user.role !== "owner") return <AccessDenied what="pengaturan hak akses" />;
            const rows = await db.rolePermission.findMany({ where: { role: { not: "owner" } } });
            return (
              <PermissionMatrix
                modules={NAV_GROUPS.flatMap((g) =>
                  g.items.map((i) => ({ module: i.module, label: i.label })),
                )}
                granted={rows.map((r) => permissionKey(r.role, r.module, r.action))}
              />
            );
          }}
        </SettingsSectionPage>
      </Suspense>
    </>
  );
}
