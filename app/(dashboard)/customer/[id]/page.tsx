import { ArrowLeft, Pencil, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { setCustomerActiveAction } from "@/app/actions/customers";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { StatusAction } from "@/components/ui/status-action";
import { TabLinks } from "@/components/ui/tab-links";
import { Prisma, type Role } from "@/generated/prisma/client";
import { AGING_BADGES, AGING_BUCKETS, AGING_LABELS, agingBucket, daysOverdue } from "@/lib/aging";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { formatNpwp, segmentBadge } from "@/lib/customer";
import { db } from "@/lib/db";
import { type SearchParams, enumParam } from "@/lib/list-params";
import { getCreditExposure } from "@/lib/queries/customers";
import { INVOICE_STATUS, SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail customer" };

const TABS = ["profil", "transaksi", "piutang"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = {
  profil: "Profil",
  transaksi: "Transaksi",
  piutang: "Piutang",
};

export default function CustomerDetailPage({ params, searchParams }: PageProps<"/customer/[id]">) {
  return (
    <div className="max-w-5xl">
      <Link href="/customer" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Customer
      </Link>
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <CustomerDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CustomerDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { user, allowed } = await checkPageAccess("customer");
  if (!allowed) return <AccessDenied what="modul Customer" />;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const tab = enumParam(await searchParams, "tab", TABS) ?? "profil";

  const [customer, canEdit, canDelete, canSeeSales, canSeeReceivables] = await Promise.all([
    db.customer.findUnique({
      where: { id },
      include: {
        sales: { select: { fullName: true } },
        segment: { select: { name: true, color: true } },
      },
    }),
    hasPermission(user.role, "customer", "edit"),
    hasPermission(user.role, "customer", "delete"),
    hasPermission(user.role, "penjualan", "view"),
    hasPermission(user.role, "piutang", "view"),
  ]);
  if (!customer) notFound();

  return (
    <>
      <PageHeader
        title={customer.name}
        subtitle={`${customer.code}${customer.city ? ` · ${customer.city}` : ""}`}
        actions={
          <>
            <span className={cn("badge", segmentBadge(customer.segment.color))}>
              {customer.segment.name}
            </span>
            {customer.isActive ? null : <span className="badge badge-secondary">Nonaktif</span>}
            {canEdit ? (
              <Link href={`/customer/${id}/edit`} className="btn btn-secondary">
                <Pencil aria-hidden />
                Ubah
              </Link>
            ) : null}
          </>
        }
      />
      <TabLinks
        label="Bagian customer"
        active={tab}
        tabs={TABS.map((t) => ({
          value: t,
          label: TAB_LABELS[t],
          href: t === "profil" ? `/customer/${id}` : `/customer/${id}?tab=${t}`,
        }))}
      />

      {tab === "profil" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="card">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Item label="Kode">
                <span className="font-mono">{customer.code}</span>
              </Item>
              <Item label="Segmen">{customer.segment.name}</Item>
              <Item label="Nama kontak">{customer.contactName ?? "-"}</Item>
              <Item label="No. telepon">{customer.phone ?? "-"}</Item>
              <Item label="Email">{customer.email ?? "-"}</Item>
              <Item label="NPWP">{formatNpwp(customer.npwp)}</Item>
              <Item label="Alamat" wide>
                {[customer.address, customer.city].filter(Boolean).join(", ") || "-"}
              </Item>
              <Item label="Sales">{customer.sales?.fullName ?? "-"}</Item>
              <Item label="Termin pembayaran">
                {customer.paymentTermDays > 0 ? `${customer.paymentTermDays} hari` : "Tunai"}
              </Item>
              <Item label="Catatan" wide>
                {customer.notes ?? "-"}
              </Item>
              <Item label="Dibuat">{formatDate(customer.createdAt, "datetime")}</Item>
              <Item label="Terakhir diubah">{formatDate(customer.updatedAt, "datetime")}</Item>
            </dl>
          </div>
          <div className="flex flex-col gap-6">
            <CreditCard customerId={id} creditLimit={customer.creditLimit} />
            {canDelete ? (
              <StatusAction
                id={id}
                name={customer.name}
                isActive={customer.isActive}
                noun="customer"
                action={setCustomerActiveAction}
                deactivateHelp="Customer tidak bisa dipilih lagi di transaksi baru. Riwayat transaksi dan piutangnya tetap tersimpan."
                activateHelp="Customer bisa dipilih lagi di transaksi baru."
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "transaksi" ? (
        canSeeSales ? (
          <SalesTab customerId={id} />
        ) : (
          <p className="card text-sm text-muted">Anda tidak memiliki akses ke data penjualan.</p>
        )
      ) : null}

      {tab === "piutang" ? (
        canSeeReceivables ? (
          <ReceivablesTab customerId={id} role={user.role} />
        ) : (
          <p className="card text-sm text-muted">Anda tidak memiliki akses ke data piutang.</p>
        )
      ) : null}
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

async function CreditCard({
  customerId,
  creditLimit,
}: {
  customerId: string;
  creditLimit: Prisma.Decimal;
}) {
  const exposure = await getCreditExposure(customerId);
  const hasCredit = creditLimit.gt(0);
  const remaining = creditLimit.minus(exposure.total);
  const usedPct = hasCredit
    ? Math.min(100, exposure.total.div(creditLimit).times(100).toNumber())
    : 0;

  return (
    <section className="card flex flex-col gap-3" data-testid="credit-card">
      <h2 className="text-sm font-semibold text-foreground">Kredit</h2>
      <Row label="Limit kredit" value={hasCredit ? formatCurrency(creditLimit) : "Tunai"} />
      <Row label="Piutang berjalan" value={formatCurrency(exposure.outstanding)} />
      <Row label="SO belum ditagih" value={formatCurrency(exposure.openOrders)} />
      {hasCredit ? (
        <>
          <div
            className="h-2 overflow-hidden rounded-full bg-surface-hover"
            role="progressbar"
            aria-label="Pemakaian limit kredit"
            aria-valuenow={Math.round(usedPct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={cn(
                "h-full rounded-full",
                usedPct >= 100
                  ? "bg-danger-600"
                  : usedPct >= 80
                    ? "bg-warning-600"
                    : "bg-success-600",
              )}
              style={{ width: `${usedPct}%` }}
            />
          </div>
          <Row
            label="Sisa limit"
            value={formatCurrency(remaining)}
            strong
            danger={remaining.lt(0)}
          />
        </>
      ) : (
        <p className="text-xs text-muted">
          Customer tanpa limit kredit hanya bisa bertransaksi tunai.
        </p>
      )}
    </section>
  );
}

function Row({
  label,
  value,
  strong,
  danger,
}: {
  label: string;
  value: string;
  strong?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted">{label}</span>
      <span
        className={cn(
          "tabular-nums",
          strong && "font-semibold text-foreground",
          danger && "text-danger-text",
        )}
      >
        {value}
      </span>
    </div>
  );
}

async function SalesTab({ customerId }: { customerId: string }) {
  const [orders, count] = await Promise.all([
    db.salesOrder.findMany({
      where: { customerId },
      orderBy: [{ orderDate: "desc" }, { number: "desc" }],
      take: 20,
      select: {
        id: true,
        number: true,
        orderDate: true,
        status: true,
        total: true,
        sales: { select: { fullName: true } },
      },
    }),
    db.salesOrder.count({ where: { customerId } }),
  ]);

  if (orders.length === 0) {
    return <p className="card text-sm text-muted">Belum ada sales order untuk customer ini.</p>;
  }
  return (
    <section className="card p-0">
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>No. SO</th>
              <th>Tanggal</th>
              <th>Sales</th>
              <th>Status</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="whitespace-nowrap">
                  <Link
                    href={`/penjualan/${o.id}`}
                    className="font-mono text-xs text-primary-text hover:underline"
                  >
                    {o.number}
                  </Link>
                </td>
                <td className="whitespace-nowrap text-muted">{formatDate(o.orderDate)}</td>
                <td className="whitespace-nowrap text-muted">{o.sales?.fullName ?? "-"}</td>
                <td>
                  <span className={cn("badge", SALES_ORDER_STATUS[o.status].badge)}>
                    {SALES_ORDER_STATUS[o.status].label}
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
      <p className="border-t border-border px-4 py-3 text-sm text-muted">
        {count > orders.length
          ? `Menampilkan ${orders.length} terbaru dari ${formatNumber(count)} sales order.`
          : `${formatNumber(count)} sales order.`}
      </p>
    </section>
  );
}

async function ReceivablesTab({ customerId, role }: { customerId: string; role: Role }) {
  const [canSeeInvoice, canPay] = await Promise.all([
    hasPermission(role, "invoice", "view"),
    hasPermission(role, "pembayaran", "create"),
  ]);
  const invoices = await db.invoice.findMany({
    where: { customerId, status: { in: ["unpaid", "partial"] } },
    orderBy: { dueDate: "asc" },
    select: {
      id: true,
      number: true,
      issueDate: true,
      dueDate: true,
      status: true,
      total: true,
      paidAmount: true,
    },
  });
  if (invoices.length === 0) {
    return <p className="card text-sm text-muted">Tidak ada piutang berjalan.</p>;
  }

  const today = new Date();
  const totals = new Map(AGING_BUCKETS.map((b) => [b, new Prisma.Decimal(0)]));
  const rows = invoices.map((inv) => {
    const remaining = inv.total.minus(inv.paidAmount);
    const bucket = agingBucket(inv.dueDate, today);
    totals.set(bucket, totals.get(bucket)!.plus(remaining));
    return { ...inv, remaining, bucket, overdue: daysOverdue(inv.dueDate, today) };
  });
  const grandTotal = rows.reduce((sum, r) => sum.plus(r.remaining), new Prisma.Decimal(0));

  return (
    <div className="flex flex-col gap-6">
      {canPay ? (
        <div className="flex justify-end">
          <Link href={`/pembayaran/baru?customer=${customerId}`} className="btn btn-primary">
            <Wallet aria-hidden />
            Catat pembayaran
          </Link>
        </div>
      ) : null}
      <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="card-stat">
          <p className="text-xs text-muted">Total piutang</p>
          <p className="mt-1 font-semibold tabular-nums">{formatCurrency(grandTotal)}</p>
        </div>
        {AGING_BUCKETS.map((b) => (
          <div key={b} className="card-stat">
            <p className="text-xs text-muted">{AGING_LABELS[b]}</p>
            <p className="mt-1 font-semibold tabular-nums">{formatCurrency(totals.get(b))}</p>
          </div>
        ))}
      </section>
      <section className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>No. invoice</th>
                <th>Tanggal</th>
                <th>Jatuh tempo</th>
                <th>Umur</th>
                <th className="text-right">Total</th>
                <th className="text-right">Dibayar</th>
                <th className="text-right">Sisa</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">
                    {canSeeInvoice ? (
                      <Link
                        href={`/invoice/${r.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {r.number}
                      </Link>
                    ) : (
                      <span className="font-mono text-xs">{r.number}</span>
                    )}
                    <span className={cn("badge ml-2", INVOICE_STATUS[r.status].badge)}>
                      {INVOICE_STATUS[r.status].label}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(r.issueDate)}</td>
                  <td className="whitespace-nowrap text-muted">{formatDate(r.dueDate)}</td>
                  <td className="whitespace-nowrap">
                    <span className={cn("badge", AGING_BADGES[r.bucket])}>
                      {r.overdue > 0 ? `Lewat ${r.overdue} hari` : AGING_LABELS.current}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                    {formatCurrency(r.total)}
                  </td>
                  <td className="text-right whitespace-nowrap text-muted tabular-nums">
                    {formatCurrency(r.paidAmount)}
                  </td>
                  <td className="text-right font-medium whitespace-nowrap tabular-nums">
                    {formatCurrency(r.remaining)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
