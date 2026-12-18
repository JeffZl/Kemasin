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
import { type SearchParams, param } from "@/lib/list-params";
import { getOrderFormOptions } from "@/lib/queries/sales-orders";

export const metadata: Metadata = { title: "Buat preorder" };

export default function NewPreOrderPage({ searchParams }: PageProps<"/preorder/baru">) {
  return (
    <div className="max-w-6xl">
      <Link href="/preorder" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Preorder
      </Link>
      <PageHeader
        title="Buat preorder"
        subtitle="Disimpan sebagai draft. Stok dialokasikan saat barang datang, lalu dijadikan SO."
      />
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <NewPreOrder searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPreOrder({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("preorder", "create");
  if (!allowed) return <AccessDenied what="pembuatan preorder" />;
  const [options, params] = await Promise.all([getOrderFormOptions(), searchParams]);
  const customerId = param(params, "customer");

  return (
    <SalesOrderForm
      kind="preorder"
      customers={options.customers}
      warehouses={options.warehouses}
      products={options.products}
      available={options.available}
      taxRate={options.tax.ppnRate}
      cancelHref="/preorder"
      initial={{
        customerId: options.customers.some((c) => c.id === customerId) ? customerId! : "",
        warehouseId: options.warehouses.length === 1 ? options.warehouses[0].id : "",
        orderDate: jakartaToday(),
        eta: "",
        includeTax: options.tax.includeTaxByDefault,
        discountAmount: "",
        downPayment: "",
        notes: "",
        items: [],
      }}
    />
  );
}
