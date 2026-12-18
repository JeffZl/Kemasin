import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { SalesOrderForm } from "@/components/sales/sales-order-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { defaultWarehouse } from "@/lib/form-defaults";
import { getGeneralSettings } from "@/lib/settings";
import { type SearchParams, param } from "@/lib/list-params";
import { getOrderFormOptions } from "@/lib/queries/sales-orders";

export const metadata: Metadata = { title: "Buat SO" };

export default function NewSalesOrderPage({ searchParams }: PageProps<"/penjualan/baru">) {
  return (
    <div className="max-w-6xl">
      <Link href="/penjualan" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Penjualan
      </Link>
      <PageHeader
        title="Buat sales order"
        subtitle="SO disimpan sebagai draft. Stok berkurang saat SO dikirim."
      />
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <NewSalesOrder searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewSalesOrder({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("penjualan", "create");
  if (!allowed) return <AccessDenied what="pembuatan SO" />;
  const [options, params, general] = await Promise.all([
    getOrderFormOptions(),
    searchParams,
    getGeneralSettings(),
  ]);
  const customerId = param(params, "customer");

  return (
    <SalesOrderForm
      customers={options.customers}
      warehouses={options.warehouses}
      products={options.products}
      available={options.available}
      taxRate={options.tax.ppnRate}
      cancelHref="/penjualan"
      initial={{
        customerId: options.customers.some((c) => c.id === customerId) ? customerId! : "",
        warehouseId: defaultWarehouse(options.warehouses, general.defaultWarehouseId),
        orderDate: jakartaToday(),
        includeTax: options.tax.includeTaxByDefault,
        discountAmount: "",
        notes: "",
        items: [],
      }}
    />
  );
}
