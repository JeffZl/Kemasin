import { ArrowLeft, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { setSupplierActiveAction } from "@/app/actions/suppliers";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { StatusAction } from "@/components/ui/status-action";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { formatNpwp } from "@/lib/customer";
import { db } from "@/lib/db";
import { OPEN_PO_STATUSES, PURCHASE_ORDER_STATUS } from "@/lib/purchase-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail supplier" };

export default function SupplierDetailPage({ params }: PageProps<"/supplier/[id]">) {
  return (
    <div className="max-w-5xl">
      <Link href="/supplier" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Supplier
      </Link>
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <SupplierDetail params={params} />
      </Suspense>
    </div>
  );
}

async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("supplier");
  if (!allowed) return <AccessDenied what="modul Supplier" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [s, canEdit, canDelete, canSeePurchases, canCreatePurchase] = await Promise.all([
    db.supplier.findUnique({ where: { id } }),
    hasPermission(user.role, "supplier", "edit"),
    hasPermission(user.role, "supplier", "delete"),
    hasPermission(user.role, "pembelian", "view"),
    hasPermission(user.role, "pembelian", "create"),
  ]);
  if (!s) notFound();

  return (
    <>
      <PageHeader
        title={s.name}
        subtitle={`${s.code}${s.city ? ` · ${s.city}` : ""}`}
        actions={
          <>
            {s.isActive ? null : <span className="badge badge-secondary">Nonaktif</span>}
            {canCreatePurchase && s.isActive ? (
              <Link href={`/pembelian/baru?supplier=${id}`} className="btn btn-primary">
                <Plus aria-hidden />
                Buat PO
              </Link>
            ) : null}
            {canEdit ? (
              <Link href={`/supplier/${id}/edit`} className="btn btn-secondary">
                <Pencil aria-hidden />
                Ubah
              </Link>
            ) : null}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="card">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Item label="Kode">
              <span className="font-mono">{s.code}</span>
            </Item>
            <Item label="Nama kontak">{s.contactName ?? "-"}</Item>
            <Item label="No. telepon">{s.phone ?? "-"}</Item>
            <Item label="Email">{s.email ?? "-"}</Item>
            <Item label="Alamat" wide>
              {[s.address, s.city].filter(Boolean).join(", ") || "-"}
            </Item>
            <Item label="NPWP">{formatNpwp(s.npwp)}</Item>
            <Item label="Termin pembayaran">
              {s.paymentTermDays > 0 ? `${s.paymentTermDays} hari` : "Tunai"}
            </Item>
            <Item label="Catatan" wide>
              {s.notes ?? "-"}
            </Item>
          </dl>
        </div>
        {canDelete ? (
          <StatusAction
            id={id}
            name={s.name}
            isActive={s.isActive}
            noun="supplier"
            action={setSupplierActiveAction}
            deactivateHelp="Supplier tidak bisa dipilih lagi di PO baru. Riwayat PO tetap tersimpan."
            activateHelp="Supplier bisa dipilih lagi di PO baru."
          />
        ) : null}
      </div>
      {canSeePurchases ? <PurchaseHistory supplierId={id} /> : null}
    </>
  );
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm whitespace-pre-line text-foreground">{children}</dd>
    </div>
  );
}

async function PurchaseHistory({ supplierId }: { supplierId: string }) {
  const [orders, count, open, received] = await Promise.all([
    db.purchaseOrder.findMany({
      where: { supplierId },
      orderBy: [{ orderDate: "desc" }, { number: "desc" }],
      take: 20,
      select: {
        id: true,
        number: true,
        orderDate: true,
        expectedDate: true,
        status: true,
        total: true,
        warehouse: { select: { code: true } },
      },
    }),
    db.purchaseOrder.count({ where: { supplierId } }),
    db.purchaseOrder.aggregate({
      where: { supplierId, status: { in: [...OPEN_PO_STATUSES] } },
      _count: { _all: true },
      _sum: { total: true },
    }),
    db.purchaseOrder.aggregate({
      where: { supplierId, status: { in: ["received", "completed"] } },
      _sum: { total: true },
    }),
  ]);

  return (
    <section className="mt-6 flex flex-col gap-4">
      <h2 className="text-base font-semibold text-foreground">Riwayat PO</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card-stat">
          <p className="text-xs text-muted">Jumlah PO</p>
          <p className="mt-1 font-semibold tabular-nums">{formatNumber(count)}</p>
        </div>
        <div className="card-stat">
          <p className="text-xs text-muted">PO berjalan</p>
          <p className="mt-1 font-semibold tabular-nums">
            {formatNumber(open._count._all)} · {formatCurrency(open._sum.total ?? 0)}
          </p>
        </div>
        <div className="card-stat">
          <p className="text-xs text-muted">Total pembelian diterima</p>
          <p className="mt-1 font-semibold tabular-nums">
            {formatCurrency(received._sum.total ?? 0)}
          </p>
        </div>
      </div>
      {orders.length === 0 ? (
        <p className="card text-sm text-muted">Belum ada PO ke supplier ini.</p>
      ) : (
        <div className="card p-0">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. PO</th>
                  <th>Tanggal</th>
                  <th>Perkiraan tiba</th>
                  <th>Gudang</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/pembelian/${o.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {o.number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{formatDate(o.orderDate)}</td>
                    <td className="whitespace-nowrap text-muted">{formatDate(o.expectedDate)}</td>
                    <td className="font-mono text-xs">{o.warehouse.code}</td>
                    <td>
                      <span className={cn("badge", PURCHASE_ORDER_STATUS[o.status].badge)}>
                        {PURCHASE_ORDER_STATUS[o.status].label}
                      </span>
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrency(o.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {count > orders.length ? (
            <p className="border-t border-border px-4 py-3 text-sm text-muted">
              Menampilkan {orders.length} PO terbaru dari {formatNumber(count)}.{" "}
              <Link
                href={`/pembelian?supplier=${supplierId}`}
                className="text-primary-text hover:underline"
              >
                Lihat semua
              </Link>
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
