import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { GoodsReceiptForm } from "@/components/purchase/goods-receipt-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { fromDateColumn, jakartaToday } from "@/lib/dates";
import { UNIT_LABELS } from "@/lib/product";
import { canReceive } from "@/lib/purchase-order-rules";

export const metadata: Metadata = { title: "Terima barang" };

export default function ReceiveGoodsPage({ params }: PageProps<"/pembelian/[id]/terima">) {
  return (
    <div className="max-w-5xl">
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <ReceiveGoods params={params} />
      </Suspense>
    </div>
  );
}

async function ReceiveGoods({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("pembelian", "edit");
  if (!allowed) return <AccessDenied what="penerimaan barang" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const order = await db.purchaseOrder.findUnique({
    where: { id },
    select: {
      number: true,
      status: true,
      orderDate: true,
      supplier: { select: { name: true } },
      warehouse: { select: { code: true, name: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          quantity: true,
          receivedQuantity: true,
          product: { select: { sku: true, name: true, unit: true } },
        },
      },
    },
  });
  if (!order) notFound();

  const back = (
    <Link href={`/pembelian/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
      <ArrowLeft aria-hidden />
      {order.number}
    </Link>
  );
  if (!canReceive(order.status)) {
    return (
      <>
        {back}
        <p className="card text-sm text-muted">
          Barang hanya bisa diterima untuk PO yang sudah dipesan dan belum diterima penuh.
        </p>
      </>
    );
  }

  const lines = order.items
    .map((i) => ({
      itemId: i.id,
      sku: i.product.sku,
      name: i.product.name,
      unit: UNIT_LABELS[i.product.unit].toLowerCase(),
      ordered: i.quantity.toString(),
      received: i.receivedQuantity.toString(),
      outstanding: i.quantity.minus(i.receivedQuantity).toString(),
    }))
    .filter((l) => Number(l.outstanding) > 0);

  return (
    <>
      {back}
      <PageHeader
        title={`Terima barang ${order.number}`}
        subtitle={`${order.supplier.name}. Isi jumlah yang benar-benar datang; sisanya tetap ditunggu.`}
      />
      <GoodsReceiptForm
        purchaseOrderId={id}
        warehouse={`${order.warehouse.name} (${order.warehouse.code})`}
        defaultDate={jakartaToday()}
        minDate={fromDateColumn(order.orderDate)}
        lines={lines}
        cancelHref={`/pembelian/${id}`}
      />
    </>
  );
}
