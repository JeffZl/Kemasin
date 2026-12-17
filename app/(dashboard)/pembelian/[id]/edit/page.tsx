import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { PurchaseOrderForm } from "@/components/purchase/purchase-order-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { fromDateColumn } from "@/lib/dates";
import { isEditable } from "@/lib/purchase-order-rules";
import { getPurchaseFormOptions } from "@/lib/queries/purchase-orders";

export const metadata: Metadata = { title: "Ubah PO" };

export default function EditPurchaseOrderPage({ params }: PageProps<"/pembelian/[id]/edit">) {
  return (
    <div className="max-w-6xl">
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <EditPurchaseOrder params={params} />
      </Suspense>
    </div>
  );
}

async function EditPurchaseOrder({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("pembelian", "create");
  if (!allowed) return <AccessDenied what="pengubahan PO" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [order, options] = await Promise.all([
    db.purchaseOrder.findUnique({ where: { id }, include: { items: { orderBy: { id: "asc" } } } }),
    getPurchaseFormOptions(),
  ]);
  if (!order) notFound();

  const back = (
    <Link href={`/pembelian/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
      <ArrowLeft aria-hidden />
      {order.number}
    </Link>
  );
  if (!isEditable(order.status)) {
    return (
      <>
        {back}
        <p className="card text-sm text-muted">Hanya PO draft yang bisa diubah.</p>
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader title={`Ubah ${order.number}`} />
      <PurchaseOrderForm
        orderId={id}
        suppliers={options.suppliers}
        warehouses={options.warehouses}
        products={options.products}
        taxRate={options.tax.ppnRate}
        cancelHref={`/pembelian/${id}`}
        initial={{
          supplierId: order.supplierId,
          warehouseId: order.warehouseId,
          orderDate: fromDateColumn(order.orderDate),
          expectedDate: order.expectedDate ? fromDateColumn(order.expectedDate) : "",
          includeTax: order.includeTax,
          notes: order.notes ?? "",
          items: order.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity.toString(),
            unitPrice: i.unitPrice.toString(),
          })),
        }}
      />
    </>
  );
}
