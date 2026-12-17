import { Construction } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { checkPageAccess } from "@/lib/auth";
import { getNavItem } from "@/lib/navigation";
import type { Module } from "@/lib/permissions";

/** Shown for modules that are not built yet. Removed module by module in later phases. */
export async function ModulePlaceholder({ module }: { module: Module }) {
  const item = getNavItem(module);
  const { allowed } = await checkPageAccess(module);

  if (!allowed) return <AccessDenied what={`modul ${item.label}`} />;

  return (
    <>
      <PageHeader title={item.label} subtitle={item.description} />
      <EmptyState
        icon={Construction}
        title="Modul belum tersedia"
        description={`Modul ${item.label} sedang dalam pengembangan dan akan tersedia di fase berikutnya.`}
      />
    </>
  );
}
