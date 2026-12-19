import { ArrowLeft, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { DeliveryActions } from "@/components/delivery/delivery-actions";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { PdfButton } from "@/components/ui/pdf-button";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDriver, isEditable } from "@/lib/delivery-rules";
import { DELIVERY_STATUS } from "@/lib/delivery-status";
import { UNIT_LABELS } from "@/lib/product";
import { SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail surat jalan" };

export default function DeliveryDetailPage({ params }: PageProps<"/pengiriman/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/pengiriman" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Pengiriman
      </Link>
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <DeliveryDetail params={params} />
      </Suspense>
    </div>
  );
}

async function DeliveryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("pengiriman");
  if (!allowed) return <AccessDenied what="modul Pengiriman" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [delivery, canEdit, canCreate, canSeeOrder] = await Promise.all([
    db.delivery.findUnique({
      where: { id },
      include: {
        driver: { select: { fullName: true, phone: true } },
        vehicle: { select: { plateNumber: true, name: true } },
        createdBy: { select: { fullName: true } },
        salesOrder: {
          select: {
            id: true,
            number: true,
            status: true,
            customer: { select: { name: true, contactName: true, phone: true } },
            warehouse: { select: { code: true, name: true } },
            items: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                quantity: true,
                product: { select: { sku: true, name: true, unit: true } },
              },
            },
          },
        },
      },
    }),
    hasPermission(user.role, "pengiriman", "edit"),
    hasPermission(user.role, "pengiriman", "create"),
    hasPermission(user.role, "penjualan", "view"),
  ]);
  // A driver can't tell another driver's note from a missing one.
  if (!delivery || (isDriver(user.role) && delivery.driverId !== user.id)) notFound();
  const status = DELIVERY_STATUS[delivery.status];
  const order = delivery.salesOrder;
  const canChange = canEdit && !isDriver(user.role) && isEditable(delivery.status);

  return (
    <>
      <PageHeader
        title={delivery.number}
        subtitle={`${order.customer.name} · ${formatDate(delivery.scheduledDate, "long")}`}
        actions={
          <>
            <span className={cn("badge", status.badge)} data-testid="delivery-status">
              {status.label}
            </span>
            {delivery.status === "cancelled" ? null : <PdfButton href={`/pengiriman/${id}/pdf`} />}
            {canChange ? (
              <Link href={`/pengiriman/${id}/edit`} className="btn btn-secondary">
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
              <Item label="Sales order">
                {canSeeOrder ? (
                  <Link
                    href={`/penjualan/${order.id}`}
                    className="font-mono text-primary-text hover:underline"
                  >
                    {order.number}
                  </Link>
                ) : (
                  <span className="font-mono">{order.number}</span>
                )}
                <span className={cn("badge mt-1", SALES_ORDER_STATUS[order.status].badge)}>
                  {SALES_ORDER_STATUS[order.status].label}
                </span>
              </Item>
              <Item label="Customer">
                {order.customer.name}
                {order.customer.contactName || order.customer.phone ? (
                  <span className="block text-xs text-muted">
                    {[order.customer.contactName, order.customer.phone].filter(Boolean).join(" · ")}
                  </span>
                ) : null}
              </Item>
              <Item label="Dari gudang">
                {order.warehouse.name}
                <span className="block font-mono text-xs text-muted">{order.warehouse.code}</span>
              </Item>
              <div className="sm:col-span-3">
                <dt className="text-xs text-muted">Alamat pengiriman</dt>
                <dd className="mt-0.5 text-sm whitespace-pre-line text-foreground">
                  {delivery.address ?? "-"}
                </dd>
              </div>
              <Item label="Driver">
                {delivery.driver ? (
                  <>
                    {delivery.driver.fullName}
                    {delivery.driver.phone ? (
                      <span className="block text-xs text-muted">{delivery.driver.phone}</span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted">Belum ditentukan</span>
                )}
              </Item>
              <Item label="Kendaraan">
                {delivery.vehicle ? (
                  <>
                    <span className="font-mono">{delivery.vehicle.plateNumber}</span>
                    <span className="block text-xs text-muted">{delivery.vehicle.name}</span>
                  </>
                ) : (
                  <span className="text-muted">Belum ditentukan</span>
                )}
              </Item>
              <Item label="Perkiraan tiba">{formatDate(delivery.eta, "datetime")}</Item>
              <Item label="Berangkat">{formatDate(delivery.departedAt, "datetime")}</Item>
              <Item label="Diterima">
                {formatDate(delivery.deliveredAt, "datetime")}
                {delivery.recipientName ? (
                  <span className="block text-xs text-muted" data-testid="recipient">
                    oleh {delivery.recipientName}
                  </span>
                ) : null}
              </Item>
              <Item label="Dibuat oleh">
                {delivery.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(delivery.createdAt, "datetime")}
                </span>
              </Item>
              {delivery.notes ? (
                <div className="sm:col-span-3">
                  <dt className="text-xs text-muted">Catatan</dt>
                  <dd className="mt-0.5 text-sm whitespace-pre-line text-foreground">
                    {delivery.notes}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="card p-0">
            <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
              Barang dikirim
            </h2>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th className="text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="font-medium text-foreground">{item.product.name}</span>
                        <span className="block font-mono text-xs text-muted">
                          {item.product.sku}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatNumber(item.quantity, { maxFractionDigits: 3 })}{" "}
                        {UNIT_LABELS[item.product.unit].toLowerCase()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {canEdit ? (
            <DeliveryActions
              deliveryId={id}
              number={delivery.number}
              status={delivery.status}
              ready={Boolean(delivery.driverId && delivery.vehicleId)}
              shipsOrder={order.status === "confirmed"}
              canCancel={canCreate && !isDriver(user.role)}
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
      <dd className="mt-0.5 flex flex-col items-start text-sm text-foreground">{children}</dd>
    </div>
  );
}
