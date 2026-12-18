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
import { isEditable } from "@/lib/pre-order-rules";

export const metadata: Metadata = { title: "Ubah preorder" };

export default function EditPreOrderPage({ params }: PageProps<"/preorder/[id]/edit">) {
  return (
    <div className="max-w-6xl">
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <EditPreOrder params={params} />
      </Suspense>
    </div>
  );
}

async function EditPreOrder({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("preorder", "edit");
  if (!allowed) return <AccessDenied what="pengubahan preorder" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [order, options] = await Promise.all([
    db.preOrder.findUnique({ where: { id }, include: { items: { orderBy: { id: "asc" } } } }),
    getOrderFormOptions(),
  ]);
  if (!order) notFound();

  const back = (
    <Link href={`/preorder/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
      <ArrowLeft aria-hidden />
      {order.number}
    </Link>
  );
  if (!isEditable(order.status)) {
    return (
      <>
        {back}
        <p className="card text-sm text-muted">Hanya preorder draft yang bisa diubah.</p>
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader title={`Ubah ${order.number}`} />
      <SalesOrderForm
        kind="preorder"
        orderId={id}
        customers={options.customers}
        warehouses={options.warehouses}
        products={options.products}
        available={options.available}
        taxRate={options.tax.ppnRate}
        cancelHref={`/preorder/${id}`}
        initial={{
          customerId: order.customerId,
          warehouseId: order.warehouseId,
          orderDate: fromDateColumn(order.orderDate),
          eta: order.eta ? fromDateColumn(order.eta) : "",
          downPayment: order.downPayment.isZero() ? "" : order.downPayment.toString(),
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
