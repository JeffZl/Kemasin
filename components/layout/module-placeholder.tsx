import { Construction, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentRole } from "@/lib/auth";
import { getNavItem } from "@/lib/navigation";
import { can, type Module } from "@/lib/permissions";

/** Shown for modules that are not built yet. Removed module by module in later phases. */
export async function ModulePlaceholder({ module }: { module: Module }) {
  const item = getNavItem(module);
  const role = await getCurrentRole();

  if (!can(role, module, "view")) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Akses ditolak"
        description={`Role Anda tidak memiliki akses ke modul ${item.label}.`}
        action={
          <Link href="/dashboard" className="btn btn-secondary">
            Kembali ke Dashboard
          </Link>
        }
      />
    );
  }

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
