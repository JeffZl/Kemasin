import { ArrowLeft, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { PurchaseOrderActions } from "@/components/purchase/purchase-order-actions";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { UNIT_LABELS } from "@/lib/product";
import { isEditable } from "@/lib/purchase-order-rules";
import { PURCHASE_ORDER_STATUS } from "@/lib/purchase-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail PO" };

const qty = (v: { toString(): string }) => formatNumber(v.toString(), { maxFractionDigits: 3 });

export default function PurchaseOrderDetailPage({ params }: PageProps<"/pembelian/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/pembelian" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Pembelian
      </Link>
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <PurchaseOrderDetail params={params} />
      </Suspense>
    </div>
  );
}

async function PurchaseOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("pembelian");
  if (!allowed) return <AccessDenied what="modul Pembelian" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [order, canManage, canReceive, canSeeSupplier] = await Promise.all([
    db.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, code: true, name: true, paymentTermDays: true } },
        warehouse: { select: { code: true, name: true } },
        createdBy: { select: { fullName: true } },
        items: {
          orderBy: { id: "asc" },
          include: { product: { select: { id: true, sku: true, name: true, unit: true } } },
        },
        receipts: {
          orderBy: [{ receivedDate: "desc" }, { number: "desc" }],
          select: {
            id: true,
            number: true,
            receivedDate: true,
            notes: true,
            createdAt: true,
            receivedBy: { select: { fullName: true } },
            items: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                quantity: true,
                product: { select: { name: true, unit: true } },
              },
            },
          },
        },
      },
    }),
    hasPermission(user.role, "pembelian", "create"),
    hasPermission(user.role, "pembelian", "edit"),
    hasPermission(user.role, "supplier", "view"),
  ]);
  if (!order) notFound();
  const status = PURCHASE_ORDER_STATUS[order.status];
  const tracksReceipt = order.status !== "draft" && order.status !== "cancelled";

  return (
    <>
      <PageHeader
        title={order.number}
        subtitle={`${order.supplier.name} · ${formatDate(order.orderDate, "long")}`}
        actions={
          <>
            <span className={cn("badge", status.badge)}>{status.label}</span>
            {canManage && isEditable(order.status) ? (
              <Link href={`/pembelian/${id}/edit`} className="btn btn-secondary">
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
              <Item label="Supplier">
                {canSeeSupplier ? (
                  <Link
                    href={`/supplier/${order.supplier.id}`}
                    className="text-primary-text hover:underline"
                  >
                    {order.supplier.name}
                  </Link>
                ) : (
                  order.supplier.name
                )}
                <span className="block font-mono text-xs text-muted">{order.supplier.code}</span>
              </Item>
              <Item label="Gudang tujuan">
                {order.warehouse.name}
                <span className="block font-mono text-xs text-muted">{order.warehouse.code}</span>
              </Item>
              <Item label="Termin supplier">
                {order.supplier.paymentTermDays > 0
                  ? `${order.supplier.paymentTermDays} hari`
                  : "Tunai"}
              </Item>
              <Item label="Perkiraan tiba">{formatDate(order.expectedDate)}</Item>
              <Item label="Dibuat oleh">
                {order.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(order.createdAt, "datetime")}
                </span>
              </Item>
              {order.notes ? (
                <div className="sm:col-span-3">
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
                    {tracksReceipt ? <th className="text-right">Diterima</th> : null}
                    <th className="text-right">Harga</th>
                    <th className="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => {
                    const complete = item.receivedQuantity.gte(item.quantity);
                    return (
                      <tr key={item.id} data-testid="po-line">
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
                          {qty(item.quantity)} {UNIT_LABELS[item.product.unit].toLowerCase()}
                        </td>
                        {tracksReceipt ? (
                          <td
                            className={cn(
                              "text-right whitespace-nowrap tabular-nums",
                              complete ? "text-success-text" : "text-muted",
                            )}
                          >
                            {qty(item.receivedQuantity)}
                          </td>
                        ) : null}
                        <td className="text-right whitespace-nowrap tabular-nums">
                          {formatCurrency(item.unitPrice)}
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
                <dd className="tabular-nums" data-testid="order-total">
                  {formatCurrency(order.total)}
                </dd>
              </div>
            </dl>
          </div>

          {order.receipts.length > 0 ? (
            <section className="flex flex-col gap-3" aria-label="Penerimaan barang">
              <h2 className="text-base font-semibold text-foreground">Penerimaan barang</h2>
              {order.receipts.map((r) => (
                <div key={r.id} className="card flex flex-col gap-2" data-testid="receipt">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-xs font-medium">{r.number}</span>
                    <span className="text-xs text-muted">
                      {formatDate(r.receivedDate, "long")} · {r.receivedBy.fullName}
                    </span>
                  </div>
                  <ul className="text-sm">
                    {r.items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-4">
                        <span>{i.product.name}</span>
                        <span className="whitespace-nowrap tabular-nums">
                          +{qty(i.quantity)} {UNIT_LABELS[i.product.unit].toLowerCase()}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {r.notes ? (
                    <p className="text-xs whitespace-pre-line text-muted">{r.notes}</p>
                  ) : null}
                </div>
              ))}
            </section>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          {canManage || canReceive ? (
            <PurchaseOrderActions
              orderId={id}
              number={order.number}
              status={order.status}
              canManage={canManage}
              canReceive={canReceive}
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
      <dd className="tabular-nums">{formatCurrency(value)}</dd>
    </div>
  );
}
