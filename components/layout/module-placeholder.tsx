import { Construction } from "lucide-react";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { getNavItem } from "@/lib/navigation";
import type { Module } from "@/lib/permissions";

/**
 * Shown for modules that are not built yet. The header renders immediately; the
 * session-dependent part streams in, so navigating here is instant.
 */
export function ModulePlaceholder({ module }: { module: Module }) {
  const item = getNavItem(module);
  return (
    <>
      <PageHeader title={item.label} subtitle={item.description} />
      <Suspense fallback={<CardSkeleton lines={3} />}>
        <PlaceholderBody module={module} />
      </Suspense>
    </>
  );
}

async function PlaceholderBody({ module }: { module: Module }) {
  const item = getNavItem(module);
  const { allowed } = await checkPageAccess(module);
  if (!allowed) return <AccessDenied what={`modul ${item.label}`} />;
  return (
    <EmptyState
      icon={Construction}
      title="Modul belum tersedia"
      description={`Modul ${item.label} sedang dalam pengembangan dan akan tersedia di fase berikutnya.`}
    />
  );
}
