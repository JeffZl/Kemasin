import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { StockNav } from "@/components/stock/stock-nav";
import { WarehouseManager } from "@/components/stock/warehouse-manager";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Gudang" };

export default function WarehousesPage() {
  return (
    <>
      <PageHeader title="Stok" subtitle="Gudang tempat stok disimpan." />
      <StockNav active="gudang" />
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <Warehouses />
      </Suspense>
    </>
  );
}

async function Warehouses() {
  const { user, allowed } = await checkPageAccess("stok");
  if (!allowed) return <AccessDenied what="modul Stok" />;
  const [warehouses, holding, canCreate, canEdit, canDelete] = await Promise.all([
    db.warehouse.findMany({
      orderBy: [{ isActive: "desc" }, { code: "asc" }],
      select: { id: true, code: true, name: true, address: true, isActive: true },
    }),
    db.stock.groupBy({
      by: ["warehouseId"],
      where: { quantity: { not: 0 } },
      _count: { _all: true },
    }),
    hasPermission(user.role, "stok", "create"),
    hasPermission(user.role, "stok", "edit"),
    hasPermission(user.role, "stok", "delete"),
  ]);
  const counts = new Map(holding.map((h) => [h.warehouseId, h._count._all]));

  return (
    <WarehouseManager
      permissions={{ canCreate, canEdit, canDelete }}
      warehouses={warehouses.map((w) => ({ ...w, productCount: counts.get(w.id) ?? 0 }))}
    />
  );
}
