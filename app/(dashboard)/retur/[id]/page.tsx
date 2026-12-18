import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { ReturnActions } from "@/components/returns/return-actions";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { UNIT_LABELS } from "@/lib/product";
import { CONDITION_LABELS, type ReturnCondition } from "@/lib/return-rules";
import { RETURN_STATUS, RETURN_TYPE_LABELS } from "@/lib/return-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail retur" };

export default function ReturnDetailPage({ params }: PageProps<"/retur/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/retur" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Retur
      </Link>
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <ReturnDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ReturnDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("retur");
  if (!allowed) return <AccessDenied what="modul Retur" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [ret, canEdit, canSeeSales, canSeePurchase] = await Promise.all([
    db.return.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
        salesOrder: { select: { id: true, number: true } },
        purchaseOrder: { select: { id: true, number: true } },
        warehouse: { select: { code: true, name: true } },
        createdBy: { select: { fullName: true } },
        items: {
          orderBy: { id: "asc" },
          include: { product: { select: { sku: true, name: true, unit: true } } },
        },
      },
    }),
    hasPermission(user.role, "retur", "edit"),
    hasPermission(user.role, "penjualan", "view"),
    hasPermission(user.role, "pembelian", "view"),
  ]);
  if (!ret) notFound();
  const status = RETURN_STATUS[ret.status];
  const customer = ret.type === "customer";
  const source = ret.salesOrder
    ? { ...ret.salesOrder, href: `/penjualan/${ret.salesOrder.id}`, visible: canSeeSales }
    : ret.purchaseOrder
      ? {
          ...ret.purchaseOrder,
          href: `/pembelian/${ret.purchaseOrder.id}`,
          visible: canSeePurchase,
        }
      : null;
  const linesValue = ret.items.reduce((sum, i) => sum.plus(i.lineTotal), ret.totalAmount.mul(0));

  return (
    <>
      <PageHeader
        title={ret.number}
        subtitle={`${RETURN_TYPE_LABELS[ret.type]} · ${formatDate(ret.returnDate, "long")}`}
        actions={
          <span className={cn("badge", status.badge)} data-testid="return-status">
            {status.label}
          </span>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <div className="card">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
              <Item label={customer ? "Customer" : "Supplier"}>
                {ret.customer?.name ?? ret.supplier?.name ?? "-"}
              </Item>
              <Item label="Dokumen asal">
                {source ? (
                  source.visible ? (
                    <Link
                      href={source.href}
                      className="font-mono text-primary-text hover:underline"
                    >
                      {source.number}
                    </Link>
                  ) : (
                    <span className="font-mono">{source.number}</span>
                  )
                ) : (
                  "-"
                )}
              </Item>
              <Item label="Gudang">
                {ret.warehouse.name}
                <span className="block font-mono text-xs text-muted">{ret.warehouse.code}</span>
              </Item>
              <Item label="Alasan">{ret.reason}</Item>
              <Item label="Dibuat oleh">
                {ret.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(ret.createdAt, "datetime")}
                </span>
              </Item>
              {ret.notes ? (
                <div className="sm:col-span-3">
                  <dt className="text-xs text-muted">Catatan</dt>
                  <dd
                    className="mt-0.5 text-sm whitespace-pre-line text-foreground"
                    data-testid="return-notes"
                  >
                    {ret.notes}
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
                    {customer ? <th>Kondisi</th> : null}
                    <th className="text-right">Nilai satuan</th>
                    <th className="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {ret.items.map((item) => (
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
                      {customer ? (
                        <td className="text-muted">
                          {CONDITION_LABELS[(item.condition ?? "baik") as ReturnCondition] ??
                            item.condition}
                        </td>
                      ) : null}
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(item.unitPrice)}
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
              <div className="flex justify-between">
                <dt className="text-muted">Nilai barang</dt>
                <dd className="tabular-nums">{formatCurrency(linesValue)}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                <dt>Nilai retur</dt>
                <dd className="tabular-nums" data-testid="return-total">
                  {formatCurrency(ret.totalAmount)}
                </dd>
              </div>
              <p className="text-xs text-muted">
                Termasuk diskon dan PPN dokumen asal, sebanding dengan barang yang diretur.
              </p>
            </dl>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {canEdit && ret.status === "draft" ? (
            <ReturnActions returnId={id} number={ret.number} customer={customer} />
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
