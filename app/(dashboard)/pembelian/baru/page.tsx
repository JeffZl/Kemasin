import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PurchaseOrderForm } from "@/components/purchase/purchase-order-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { defaultWarehouse } from "@/lib/form-defaults";
import { getGeneralSettings } from "@/lib/settings";
import { type SearchParams, param } from "@/lib/list-params";
import { getPurchaseFormOptions } from "@/lib/queries/purchase-orders";

export const metadata: Metadata = { title: "Buat PO" };

export default function NewPurchaseOrderPage({ searchParams }: PageProps<"/pembelian/baru">) {
  return (
    <div className="max-w-6xl">
      <Link href="/pembelian" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Pembelian
      </Link>
      <PageHeader
        title="Buat purchase order"
        subtitle="PO disimpan sebagai draft. Stok bertambah saat barang diterima."
      />
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <NewPurchaseOrder searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPurchaseOrder({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("pembelian", "create");
  if (!allowed) return <AccessDenied what="pembuatan PO" />;
  const [options, params, general] = await Promise.all([
    getPurchaseFormOptions(),
    searchParams,
    getGeneralSettings(),
  ]);
  const supplierId = param(params, "supplier");

  return (
    <PurchaseOrderForm
      suppliers={options.suppliers}
      warehouses={options.warehouses}
      products={options.products}
      taxRate={options.tax.ppnRate}
      cancelHref="/pembelian"
      initial={{
        supplierId: options.suppliers.some((s) => s.id === supplierId) ? supplierId! : "",
        warehouseId: defaultWarehouse(options.warehouses, general.defaultWarehouseId),
        orderDate: jakartaToday(),
        expectedDate: "",
        includeTax: options.tax.includeTaxByDefault,
        notes: "",
        items: [],
      }}
    />
  );
}
