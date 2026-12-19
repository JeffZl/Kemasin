import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { DeletePayment } from "@/components/payments/delete-payment";
import { PaymentProof } from "@/components/payments/payment-proof";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { isPdfPath } from "@/lib/files";
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import { INVOICE_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail pembayaran" };

export default function PaymentDetailPage({ params }: PageProps<"/pembayaran/[id]">) {
  return (
    <div className="max-w-5xl">
      <Link href="/pembayaran" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Pembayaran
      </Link>
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <PaymentDetail params={params} />
      </Suspense>
    </div>
  );
}

async function PaymentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("pembayaran");
  if (!allowed) return <AccessDenied what="modul Pembayaran" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [payment, canDelete, canEdit, canSeeInvoice] = await Promise.all([
    db.payment.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, code: true, name: true } },
        createdBy: { select: { fullName: true } },
        allocations: {
          orderBy: { invoice: { dueDate: "asc" } },
          include: {
            invoice: {
              select: {
                id: true,
                number: true,
                dueDate: true,
                status: true,
                total: true,
                paidAmount: true,
              },
            },
          },
        },
      },
    }),
    hasPermission(user.role, "pembayaran", "delete"),
    hasPermission(user.role, "pembayaran", "edit"),
    hasPermission(user.role, "invoice", "view"),
  ]);
  if (!payment) notFound();

  return (
    <>
      <PageHeader
        title={payment.number}
        subtitle={`${payment.customer.name} · ${formatDate(payment.paymentDate, "long")}`}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <div className="card">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
              <Item label="Customer">
                <Link
                  href={`/customer/${payment.customer.id}?tab=piutang`}
                  className="text-primary-text hover:underline"
                >
                  {payment.customer.name}
                </Link>
                <span className="block font-mono text-xs text-muted">{payment.customer.code}</span>
              </Item>
              <Item label="Jumlah">
                <span className="text-base font-semibold" data-testid="payment-amount">
                  {formatCurrency(payment.amount)}
                </span>
              </Item>
              <Item label="Metode">{PAYMENT_METHOD_LABELS[payment.method]}</Item>
              <Item label="Referensi">
                <span className="font-mono text-xs">{payment.reference ?? "-"}</span>
              </Item>
              <Item label="Dicatat oleh">
                {payment.createdBy.fullName}
                <span className="block text-xs text-muted">
                  {formatDate(payment.createdAt, "datetime")}
                </span>
              </Item>
              {payment.notes ? (
                <div className="sm:col-span-3">
                  <dt className="text-xs text-muted">Catatan</dt>
                  <dd className="mt-0.5 text-sm whitespace-pre-line text-foreground">
                    {payment.notes}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <section className="card p-0" aria-label="Alokasi">
            <h2 className="px-4 pt-4 text-sm font-semibold text-foreground">Alokasi ke invoice</h2>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>No. invoice</th>
                    <th>Jatuh tempo</th>
                    <th>Status sekarang</th>
                    <th className="text-right">Sisa sekarang</th>
                    <th className="text-right">Dialokasikan</th>
                  </tr>
                </thead>
                <tbody>
                  {payment.allocations.map((a) => (
                    <tr key={a.id} data-testid="allocation">
                      <td className="whitespace-nowrap">
                        {canSeeInvoice ? (
                          <Link
                            href={`/invoice/${a.invoice.id}`}
                            className="font-mono text-xs font-medium text-primary-text hover:underline"
                          >
                            {a.invoice.number}
                          </Link>
                        ) : (
                          <span className="font-mono text-xs">{a.invoice.number}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-muted">
                        {formatDate(a.invoice.dueDate)}
                      </td>
                      <td>
                        <span className={cn("badge", INVOICE_STATUS[a.invoice.status].badge)}>
                          {INVOICE_STATUS[a.invoice.status].label}
                        </span>
                      </td>
                      <td className="text-right whitespace-nowrap text-muted tabular-nums">
                        {formatCurrency(a.invoice.total.minus(a.invoice.paidAmount))}
                      </td>
                      <td className="text-right font-medium whitespace-nowrap tabular-nums">
                        {formatCurrency(a.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <div className="flex flex-col gap-6">
          <PaymentProof
            id={id}
            canEdit={canEdit}
            proof={
              payment.proofPath
                ? {
                    pdf: isPdfPath(payment.proofPath),
                    // The random file name changes with every upload.
                    version: payment.proofPath.split("/").at(-1)!.slice(0, 8),
                  }
                : null
            }
          />
          {canDelete ? <DeletePayment id={id} number={payment.number} /> : null}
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
