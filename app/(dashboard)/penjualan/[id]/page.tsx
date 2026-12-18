import { ArrowLeft, Pencil, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { SalesOrderActions } from "@/components/sales/sales-order-actions";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  ACTIVE_DELIVERY_STATUSES,
  OPEN_DELIVERY_STATUSES,
  canDeliverOrder,
} from "@/lib/delivery-rules";
import { DELIVERY_STATUS } from "@/lib/delivery-status";
import { UNIT_LABELS } from "@/lib/product";
import { getCreditExposure } from "@/lib/queries/customers";
import { canOverrideCredit, checkCredit, findShortages, isEditable } from "@/lib/sales-order-rules";
import { INVOICE_STATUS, SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail SO" };

export default function SalesOrderDetailPage({ params }: PageProps<"/penjualan/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/penjualan" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Penjualan
      </Link>
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <SalesOrderDetail params={params} />
      </Suspense>
    </div>
  );
}

async function SalesOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("penjualan");
  if (!allowed) return <AccessDenied what="modul Penjualan" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [order, canEdit, canSeeInvoice, canSeeDelivery, canCreateDelivery] = await Promise.all([
    db.salesOrder.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, code: true, name: true, creditLimit: true } },
        warehouse: { select: { code: true, name: true } },
        sales: { select: { fullName: true } },
        createdBy: { select: { fullName: true } },
        items: {
          orderBy: { id: "asc" },
          include: { product: { select: { id: true, sku: true, name: true, unit: true } } },
        },
        invoices: {
          orderBy: { createdAt: "desc" },
          select: { id: true, number: true, status: true, dueDate: true, total: true },
        },
        deliveries: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            number: true,
            status: true,
            scheduledDate: true,
            driver: { select: { fullName: true } },
          },
        },
      },
    }),
    hasPermission(user.role, "penjualan", "edit"),
    hasPermission(user.role, "invoice", "view"),
    hasPermission(user.role, "pengiriman", "view"),
    hasPermission(user.role, "pengiriman", "create"),
  ]);
  if (!order) notFound();
  const status = SALES_ORDER_STATUS[order.status];
  const open: readonly string[] = OPEN_DELIVERY_STATUSES;
  const active: readonly string[] = ACTIVE_DELIVERY_STATUSES;
  const openDelivery = order.deliveries.find((d) => open.includes(d.status)) ?? null;
  const needsDelivery =
    canDeliverOrder(order.status) && !order.deliveries.some((d) => active.includes(d.status));

  // What the next step would run into, computed the same way the server checks it.
  let credit: { exceededBy: string; canOverride: boolean } | null = null;
  if (canEdit && order.status === "draft") {
    const exposure = await getCreditExposure(order.customerId);
    const check = checkCredit(order.customer.creditLimit, exposure.total, order.total);
    if (!check.ok) {
      credit = {
        exceededBy: formatCurrency(check.exceededBy.toString()),
        canOverride: canOverrideCredit(user.role),
      };
    }
  }
  let shortages: string[] = [];
  if (canEdit && order.status === "confirmed") {
    const stocks = await db.stock.findMany({
      where: {
        warehouseId: order.warehouseId,
        productId: { in: order.items.map((i) => i.productId) },
      },
      select: { productId: true, quantity: true, reserved: true },
    });
    const names = new Map(order.items.map((i) => [i.productId, i.product.name]));
    shortages = findShortages(order.items, new Map(stocks.map((s) => [s.productId, s]))).map(
      (s) =>
        `${names.get(s.productId)}: tersedia ${formatNumber(s.available.toString(), { maxFractionDigits: 3 })}, perlu ${formatNumber(s.needed.toString(), { maxFractionDigits: 3 })}`,
    );
  }

  return (
    <>
      <PageHeader
        title={order.number}
        subtitle={`${order.customer.name} · ${formatDate(order.orderDate, "long")}`}
        actions={
          <>
            <span className={cn("badge", status.badge)}>{status.label}</span>
            {canEdit && isEditable(order.status) ? (
              <Link href={`/penjualan/${id}/edit`} className="btn btn-secondary">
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
              <Item label="Dibuat oleh">
                {order.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(order.createdAt, "datetime")}
                </span>
              </Item>
              <Item label="Dikirim">{formatDate(order.shippedAt, "datetime")}</Item>
              <Item label="Selesai">{formatDate(order.completedAt, "datetime")}</Item>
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
                    <th className="text-right">Harga</th>
                    <th className="text-right">Diskon</th>
                    <th className="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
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
                        {formatNumber(item.quantity, { maxFractionDigits: 3 })}{" "}
                        {UNIT_LABELS[item.product.unit].toLowerCase()}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="text-right whitespace-nowrap text-muted tabular-nums">
                        {item.discount.isZero() ? "-" : formatCurrency(item.discount)}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(item.lineTotal)}
                      </td>
                    </tr>
                  ))}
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
                <dd className="tabular-nums" data-testid="order-total">
                  {formatCurrency(order.total)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {canEdit ? (
            <SalesOrderActions
              orderId={id}
              number={order.number}
              status={order.status}
              credit={credit}
              shortages={shortages}
              openDelivery={openDelivery && { id: openDelivery.id, number: openDelivery.number }}
            />
          ) : null}
          {canSeeDelivery && (order.deliveries.length > 0 || needsDelivery) ? (
            <section className="card flex flex-col gap-3" aria-label="Pengiriman">
              <h2 className="text-sm font-semibold text-foreground">Pengiriman</h2>
              {order.deliveries.map((d) => (
                <div key={d.id} className="flex flex-col gap-1 text-sm" data-testid="delivery">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/pengiriman/${d.id}`}
                      className="font-mono text-xs font-medium text-primary-text hover:underline"
                    >
                      {d.number}
                    </Link>
                    <span className={cn("badge", DELIVERY_STATUS[d.status].badge)}>
                      {DELIVERY_STATUS[d.status].label}
                    </span>
                  </div>
                  <span className="text-muted">
                    {formatDate(d.scheduledDate)} ·{" "}
                    {d.driver?.fullName ?? "driver belum ditentukan"}
                  </span>
                </div>
              ))}
              {needsDelivery && canCreateDelivery ? (
                <Link href={`/pengiriman/baru?so=${id}`} className="btn btn-secondary">
                  <Truck aria-hidden />
                  {order.status === "shipping" ? "Buat surat jalan ulang" : "Buat surat jalan"}
                </Link>
              ) : null}
            </section>
          ) : null}
          {order.invoices.length > 0 ? (
            <section className="card flex flex-col gap-2" aria-label="Invoice">
              <h2 className="text-sm font-semibold text-foreground">Invoice</h2>
              {order.invoices.map((inv) => (
                <div key={inv.id} className="flex flex-col gap-1 text-sm" data-testid="invoice">
                  <div className="flex items-center justify-between gap-2">
                    {canSeeInvoice ? (
                      <Link
                        href={`/invoice/${inv.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {inv.number}
                      </Link>
                    ) : (
                      <span className="font-mono text-xs">{inv.number}</span>
                    )}
                    <span className={cn("badge", INVOICE_STATUS[inv.status].badge)}>
                      {INVOICE_STATUS[inv.status].label}
                    </span>
                  </div>
                  <span className="text-muted">
                    {formatCurrency(inv.total)} · jatuh tempo {formatDate(inv.dueDate)}
                  </span>
                </div>
              ))}
            </section>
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
