import { ArrowLeft, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { PreOrderActions } from "@/components/preorder/pre-order-actions";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { jakartaToday } from "@/lib/dates";
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import { isEditable } from "@/lib/pre-order-rules";
import { PRE_ORDER_STATUS } from "@/lib/pre-order-status";
import { UNIT_LABELS } from "@/lib/product";
import { canOverrideCredit } from "@/lib/sales-order-rules";
import { SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail preorder" };

const qty = (v: { toString(): string }) => formatNumber(v.toString(), { maxFractionDigits: 3 });

export default function PreOrderDetailPage({ params }: PageProps<"/preorder/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/preorder" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Preorder
      </Link>
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <PreOrderDetail params={params} />
      </Suspense>
    </div>
  );
}

async function PreOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("preorder");
  if (!allowed) return <AccessDenied what="modul Preorder" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [order, canEdit, canSeeOrder, canSeePayment] = await Promise.all([
    db.preOrder.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, code: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        sales: { select: { fullName: true } },
        createdBy: { select: { fullName: true } },
        salesOrder: { select: { id: true, number: true, status: true } },
        downPaymentRecord: {
          select: { id: true, number: true, paymentDate: true, method: true },
        },
        items: {
          orderBy: { id: "asc" },
          include: { product: { select: { id: true, sku: true, name: true, unit: true } } },
        },
      },
    }),
    hasPermission(user.role, "preorder", "edit"),
    hasPermission(user.role, "penjualan", "view"),
    hasPermission(user.role, "pembayaran", "view"),
  ]);
  if (!order) notFound();
  const status = PRE_ORDER_STATUS[order.status];
  const open = order.status === "draft" || order.status === "confirmed";
  const stocks = open
    ? await db.stock.findMany({
        where: {
          warehouseId: order.warehouseId,
          productId: { in: order.items.map((i) => i.productId) },
        },
        select: { productId: true, quantity: true, reserved: true },
      })
    : [];
  const free = new Map(stocks.map((s) => [s.productId, s.quantity.minus(s.reserved)]));
  const partlyAllocated = order.items.some((i) => i.allocatedQuantity.gt(0));

  return (
    <>
      <PageHeader
        title={order.number}
        subtitle={`${order.customer.name} · ${formatDate(order.orderDate, "long")}`}
        actions={
          <>
            <span className={cn("badge", status.badge)}>{status.label}</span>
            {canEdit && isEditable(order.status) ? (
              <Link href={`/preorder/${id}/edit`} className="btn btn-secondary">
                <Pencil aria-hidden />
                Ubah
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <div className="card">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
              <Item label="Customer">
                <Link
                  href={`/customer/${order.customer.id}`}
                  className="text-primary-text hover:underline"
                >
                  {order.customer.name}
                </Link>
                <span className="block font-mono text-xs text-muted">{order.customer.code}</span>
              </Item>
              <Item label="Gudang">
                {order.warehouse.name}
                <span className="block font-mono text-xs text-muted">{order.warehouse.code}</span>
              </Item>
              <Item label="Sales">{order.sales?.fullName ?? "-"}</Item>
              <Item label="Perkiraan barang ada">{formatDate(order.eta)}</Item>
              <Item label="DP">
                {order.downPayment.isZero() ? (
                  "-"
                ) : (
                  <span data-testid="down-payment">{formatCurrency(order.downPayment)}</span>
                )}
                {order.downPaymentRecord ? (
                  <span className="block text-xs text-muted">
                    {canSeePayment ? (
                      <Link
                        href={`/pembayaran/${order.downPaymentRecord.id}`}
                        className="font-mono text-primary-text hover:underline"
                      >
                        {order.downPaymentRecord.number}
                      </Link>
                    ) : (
                      <span className="font-mono">{order.downPaymentRecord.number}</span>
                    )}{" "}
                    · {PAYMENT_METHOD_LABELS[order.downPaymentRecord.method]},{" "}
                    {formatDate(order.downPaymentRecord.paymentDate)}
                  </span>
                ) : null}
              </Item>
              <Item label="Sales order">
                {order.salesOrder ? (
                  <>
                    {canSeeOrder ? (
                      <Link
                        href={`/penjualan/${order.salesOrder.id}`}
                        className="font-mono text-primary-text hover:underline"
                        data-testid="converted-order"
                      >
                        {order.salesOrder.number}
                      </Link>
                    ) : (
                      <span className="font-mono">{order.salesOrder.number}</span>
                    )}
                    <span className="block text-xs text-muted">
                      {SALES_ORDER_STATUS[order.salesOrder.status].label}
                    </span>
                  </>
                ) : (
                  "-"
                )}
              </Item>
              <Item label="Dibuat oleh">
                {order.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(order.createdAt, "datetime")}
                </span>
              </Item>
              {order.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted">Catatan</dt>
                  <dd className="mt-0.5 text-sm whitespace-pre-line text-foreground">
                    {order.notes}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="card p-0">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th className="text-right">Jumlah</th>
                    <th className="text-right">Teralokasi</th>
                    {open ? <th className="text-right">Stok bebas</th> : null}
                    <th className="text-right">Harga</th>
                    <th className="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => {
                    const unit = UNIT_LABELS[item.product.unit].toLowerCase();
                    const full = item.allocatedQuantity.gte(item.quantity);
                    return (
                      <tr key={item.id} data-testid="preorder-line">
                        <td>
                          <Link
                            href={`/produk/${item.product.id}`}
                            className="font-medium text-foreground hover:text-primary-text"
                          >
                            {item.product.name}
                          </Link>
                          <span className="block font-mono text-xs text-muted">
                            {item.product.sku}
                          </span>
                        </td>
                        <td className="text-right whitespace-nowrap tabular-nums">
                          {qty(item.quantity)} {unit}
                        </td>
                        <td
                          className={cn(
                            "text-right whitespace-nowrap tabular-nums",
                            full ? "text-success-text" : "text-muted",
                          )}
                        >
                          {qty(item.allocatedQuantity)}
                        </td>
                        {open ? (
                          <td className="text-right whitespace-nowrap text-muted tabular-nums">
                            {qty(free.get(item.productId) ?? 0)}
                          </td>
                        ) : null}
                        <td className="text-right whitespace-nowrap tabular-nums">
                          {formatCurrency(item.unitPrice)}
                          {item.discount.isZero() ? null : (
                            <span className="block text-xs text-muted">
                              diskon {formatCurrency(item.discount)}
                            </span>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap tabular-nums">
                          {formatCurrency(item.lineTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <dl className="ml-auto flex max-w-sm flex-col gap-2 border-t border-border p-4 text-sm">
              <Total label="Subtotal" value={order.subtotal} />
              {order.discountAmount.isZero() ? null : (
                <Total label="Diskon" value={order.discountAmount.neg()} />
              )}
              {order.includeTax ? (
                <Total label={`PPN ${formatNumber(order.taxRate)}%`} value={order.taxAmount} />
              ) : (
                <div className="flex justify-between text-muted">
                  <dt>PPN</dt>
                  <dd>Tanpa PPN</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                <dt>Total</dt>
                <dd className="tabular-nums" data-testid="preorder-total">
                  {formatCurrency(order.total)}
                </dd>
              </div>
              {order.downPayment.isZero() ? null : (
                <Total label="Sisa setelah DP" value={order.total.minus(order.downPayment)} />
              )}
            </dl>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {canEdit ? (
            <PreOrderActions
              preOrderId={id}
              number={order.number}
              status={order.status}
              downPayment={order.downPayment.isZero() ? null : formatCurrency(order.downPayment)}
              today={jakartaToday()}
              canOverrideCredit={canOverrideCredit(user.role)}
              partlyAllocated={partlyAllocated}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-foreground">{children}</dd>
    </div>
  );
}

function Total({ label, value }: { label: string; value: { toString(): string } }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{label}</dt>
      <dd className="text-foreground tabular-nums">{formatCurrency(value.toString())}</dd>
    </div>
  );
}
