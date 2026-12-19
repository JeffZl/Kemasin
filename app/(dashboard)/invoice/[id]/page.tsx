import { ArrowLeft, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { PdfButton } from "@/components/ui/pdf-button";
import { CardSkeleton } from "@/components/ui/skeleton";
import { daysOverdue } from "@/lib/aging";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import { UNIT_LABELS } from "@/lib/product";
import { INVOICE_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail invoice" };

export default function InvoiceDetailPage({ params }: PageProps<"/invoice/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/invoice" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Invoice
      </Link>
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <InvoiceDetail params={params} />
      </Suspense>
    </div>
  );
}

async function InvoiceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("invoice");
  if (!allowed) return <AccessDenied what="modul Invoice" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [invoice, canPay, canSeePayments, canSeeOrder] = await Promise.all([
    db.invoice.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, code: true, name: true, address: true, city: true } },
        createdBy: { select: { fullName: true } },
        salesOrder: {
          select: {
            id: true,
            number: true,
            discountAmount: true,
            taxRate: true,
            includeTax: true,
            items: {
              orderBy: { id: "asc" },
              include: { product: { select: { sku: true, name: true, unit: true } } },
            },
          },
        },
        allocations: {
          orderBy: { payment: { paymentDate: "asc" } },
          include: {
            payment: {
              select: { id: true, number: true, paymentDate: true, method: true, reference: true },
            },
          },
        },
      },
    }),
    hasPermission(user.role, "pembayaran", "create"),
    hasPermission(user.role, "pembayaran", "view"),
    hasPermission(user.role, "penjualan", "view"),
  ]);
  if (!invoice) notFound();
  const status = INVOICE_STATUS[invoice.status];
  const remaining = invoice.total.minus(invoice.paidAmount);
  const open = invoice.status === "unpaid" || invoice.status === "partial";
  const overdue = open ? daysOverdue(invoice.dueDate, new Date()) : 0;
  const so = invoice.salesOrder;
  const qty = (v: { toString(): string }) => formatNumber(v.toString(), { maxFractionDigits: 3 });

  return (
    <>
      <PageHeader
        title={invoice.number}
        subtitle={`${invoice.customer.name} · ${formatDate(invoice.issueDate, "long")}`}
        actions={
          <>
            <span className={cn("badge", status.badge)}>{status.label}</span>
            <PdfButton href={`/invoice/${id}/pdf`} />
            {canPay && open ? (
              <Link href={`/pembayaran/baru?invoice=${id}`} className="btn btn-primary">
                <Wallet aria-hidden />
                Catat pembayaran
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
                  href={`/customer/${invoice.customer.id}?tab=piutang`}
                  className="text-primary-text hover:underline"
                >
                  {invoice.customer.name}
                </Link>
                <span className="block font-mono text-xs text-muted">{invoice.customer.code}</span>
              </Item>
              <Item label="Sales order">
                {canSeeOrder ? (
                  <Link
                    href={`/penjualan/${so.id}`}
                    className="font-mono text-xs text-primary-text hover:underline"
                  >
                    {so.number}
                  </Link>
                ) : (
                  <span className="font-mono text-xs">{so.number}</span>
                )}
              </Item>
              <Item label="Jatuh tempo">
                <span className={overdue > 0 ? "text-danger-text" : undefined}>
                  {formatDate(invoice.dueDate, "long")}
                </span>
                {overdue > 0 ? (
                  <span className="block text-xs text-danger-text">Lewat {overdue} hari</span>
                ) : null}
              </Item>
              <Item label="Alamat">
                {[invoice.customer.address, invoice.customer.city].filter(Boolean).join(", ") ||
                  "-"}
              </Item>
              <Item label="Dibuat oleh">
                {invoice.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(invoice.createdAt, "datetime")}
                </span>
              </Item>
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
                  {so.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="font-medium text-foreground">{item.product.name}</span>
                        <span className="block font-mono text-xs text-muted">
                          {item.product.sku}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {qty(item.quantity)} {UNIT_LABELS[item.product.unit].toLowerCase()}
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
              {so.discountAmount.isZero() ? null : (
                <>
                  <Total label="Jumlah" value={invoice.subtotal.plus(so.discountAmount)} />
                  <Total label="Diskon" value={so.discountAmount.neg()} />
                </>
              )}
              <Total label="Dasar pengenaan pajak" value={invoice.subtotal} />
              {so.includeTax ? (
                <Total label={`PPN ${formatNumber(so.taxRate)}%`} value={invoice.taxAmount} />
              ) : (
                <div className="flex justify-between text-muted">
                  <dt>PPN</dt>
                  <dd>Tanpa PPN</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                <dt>Total</dt>
                <dd className="tabular-nums" data-testid="invoice-total">
                  {formatCurrency(invoice.total)}
                </dd>
              </div>
              <Total label="Dibayar" value={invoice.paidAmount} />
              <div className="flex justify-between font-semibold text-foreground">
                <dt>Sisa tagihan</dt>
                <dd className="tabular-nums" data-testid="invoice-remaining">
                  {formatCurrency(remaining)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <section className="card flex h-fit flex-col gap-3" aria-label="Riwayat pembayaran">
          <h2 className="text-sm font-semibold text-foreground">Riwayat pembayaran</h2>
          {invoice.allocations.length === 0 ? (
            <p className="text-sm text-muted">Belum ada pembayaran.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {invoice.allocations.map((a) => (
                <li key={a.id} className="flex flex-col gap-0.5 text-sm" data-testid="payment">
                  <div className="flex items-center justify-between gap-2">
                    {canSeePayments ? (
                      <Link
                        href={`/pembayaran/${a.payment.id}`}
                        className="font-mono text-xs text-primary-text hover:underline"
                      >
                        {a.payment.number}
                      </Link>
                    ) : (
                      <span className="font-mono text-xs">{a.payment.number}</span>
                    )}
                    <span className="font-medium tabular-nums">{formatCurrency(a.amount)}</span>
                  </div>
                  <span className="text-xs text-muted">
                    {formatDate(a.payment.paymentDate)} · {PAYMENT_METHOD_LABELS[a.payment.method]}
                    {a.payment.reference ? ` · ${a.payment.reference}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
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
