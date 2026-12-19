import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { ProductMasterTabs } from "@/components/products/master-tabs";
import { UnitManager } from "@/components/products/unit-manager";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Satuan produk" };

export default function UnitsPage() {
  return (
    <div className="max-w-4xl">
      <Link href="/produk" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Produk
      </Link>
      <PageHeader
        title="Satuan produk"
        subtitle="Satuan untuk menghitung stok dan transaksi, mis. Pcs, Bal, Kg."
      />
      <ProductMasterTabs active="satuan" />
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <Units />
      </Suspense>
    </div>
  );
}

async function Units() {
  const { user, allowed } = await checkPageAccess("produk");
  if (!allowed) return <AccessDenied what="modul Produk" />;
  const [units, canEdit, canDelete] = await Promise.all([
    db.unit.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        allowsFraction: true,
        isActive: true,
        _count: { select: { products: true } },
      },
    }),
    hasPermission(user.role, "produk", "edit"),
    hasPermission(user.role, "produk", "delete"),
  ]);
  return (
    <UnitManager
      canEdit={canEdit}
      canDelete={canDelete}
      units={units.map(({ _count, ...u }) => ({ ...u, productCount: _count.products }))}
    />
  );
}
