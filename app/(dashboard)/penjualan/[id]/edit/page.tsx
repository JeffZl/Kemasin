import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { SalesOrderForm } from "@/components/sales/sales-order-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { fromDateColumn } from "@/lib/dates";
import { getOrderFormOptions } from "@/lib/queries/sales-orders";
import { isEditable } from "@/lib/sales-order-rules";

export const metadata: Metadata = { title: "Ubah SO" };

export default function EditSalesOrderPage({ params }: PageProps<"/penjualan/[id]/edit">) {
  return (
    <div className="max-w-6xl">
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <EditSalesOrder params={params} />
      </Suspense>
    </div>
  );
}

async function EditSalesOrder({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("penjualan", "edit");
  if (!allowed) return <AccessDenied what="pengubahan SO" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [order, options] = await Promise.all([
    db.salesOrder.findUnique({ where: { id }, include: { items: { orderBy: { id: "asc" } } } }),
    getOrderFormOptions(),
  ]);
  if (!order) notFound();

  const back = (
    <Link href={`/penjualan/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
      <ArrowLeft aria-hidden />
      {order.number}
    </Link>
  );
  if (!isEditable(order.status)) {
    return (
      <>
        {back}
        <p className="card text-sm text-muted">Hanya SO draft yang bisa diubah.</p>
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader title={`Ubah ${order.number}`} />
      <SalesOrderForm
        orderId={id}
        customers={options.customers}
        warehouses={options.warehouses}
        products={options.products}
        available={options.available}
        taxRate={options.tax.ppnRate}
        cancelHref={`/penjualan/${id}`}
        initial={{
          customerId: order.customerId,
          warehouseId: order.warehouseId,
          orderDate: fromDateColumn(order.orderDate),
          includeTax: order.includeTax,
          discountAmount: order.discountAmount.isZero() ? "" : order.discountAmount.toString(),
          notes: order.notes ?? "",
          items: order.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity.toString(),
            unitPrice: i.unitPrice.toString(),
            discount: i.discount.isZero() ? "" : i.discount.toString(),
          })),
        }}
      />
    </>
  );
}
