import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { AdjustmentForm } from "@/components/stock/adjustment-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { type SearchParams, param } from "@/lib/list-params";
import { UNIT_LABELS } from "@/lib/product";

export const metadata: Metadata = { title: "Penyesuaian stok" };

export default function AdjustmentPage({ searchParams }: PageProps<"/stok/penyesuaian">) {
  return (
    <div className="max-w-3xl">
      <Link href="/stok" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Stok
      </Link>
      <PageHeader
        title="Penyesuaian stok"
        subtitle="Isi jumlah hasil hitung fisik. Selisihnya dicatat di buku besar stok."
      />
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Adjustment searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Adjustment({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("stok", "create");
  if (!allowed) return <AccessDenied what="penyesuaian stok" />;

  const params = await searchParams;
  const [products, warehouses, stocks] = await Promise.all([
    db.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, unit: true },
    }),
    db.warehouse.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    db.stock.findMany({
      where: { warehouse: { isActive: true } },
      select: { productId: true, warehouseId: true, quantity: true, reserved: true },
    }),
  ]);
  const productId = param(params, "produk");
  const warehouseId = param(params, "gudang");

  return (
    <div className="card">
      <AdjustmentForm
        products={products.map((p) => ({ ...p, unit: UNIT_LABELS[p.unit].toLowerCase() }))}
        warehouses={warehouses}
        stock={Object.fromEntries(
          stocks.map((s) => [
            `${s.productId}:${s.warehouseId}`,
            { quantity: s.quantity.toString(), reserved: s.reserved.toString() },
          ]),
        )}
        initialProductId={products.some((p) => p.id === productId) ? productId : undefined}
        initialWarehouseId={warehouses.some((w) => w.id === warehouseId) ? warehouseId : undefined}
      />
    </div>
  );
}
