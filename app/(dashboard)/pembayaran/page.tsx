import { Plus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { DateFilter } from "@/components/ui/date-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { ExportButton } from "@/components/ui/export-button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { paymentFilter } from "@/lib/list-filters";
import { type SearchParams, pageParam, pagination, param } from "@/lib/list-params";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import { formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Pembayaran" };

export default function PaymentsPage({ searchParams }: PageProps<"/pembayaran">) {
  return (
    <>
      <PageHeader
        title="Pembayaran"
        subtitle="Pembayaran dari customer dan alokasinya ke invoice."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <PaymentList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("pembayaran");
  if (!allowed || !(await hasPermission(user.role, "pembayaran", "create"))) return null;
  return (
    <Link href="/pembayaran/baru" className="btn btn-primary">
      <Plus aria-hidden />
      Catat pembayaran
    </Link>
  );
}

async function PaymentList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("pembayaran");
  if (!allowed) return <AccessDenied what="modul Pembayaran" />;

  const params = await searchParams;
  const canExport = await hasPermission(user.role, "pembayaran", "export");
  const deleted = param(params, "dihapus") === "1";
  const { where, filtered } = paymentFilter(params);

  const [total, sum] = await Promise.all([
    db.payment.count({ where }),
    db.payment.aggregate({ where, _sum: { amount: true } }),
  ]);
  const page = pagination(pageParam(params), total);
  const payments = await db.payment.findMany({
    where,
    orderBy: [{ paymentDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      paymentDate: true,
      amount: true,
      method: true,
      reference: true,
      proofPath: true,
      customer: { select: { name: true } },
      _count: { select: { allocations: true } },
    },
  });

  return (
    <div className="flex flex-col gap-4">
      {deleted ? (
        <p
          role="status"
          className="rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success-text"
        >
          Pembayaran dihapus. Sisa tagihan invoice sudah dikembalikan.
        </p>
      ) : null}
      <div className="card p-0">
        <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <Suspense>
            <SearchInput
              placeholder="Cari no. bayar, referensi, customer"
              className="sm:max-w-xs sm:flex-1"
            />
            <FilterSelect
              name="metode"
              label="Filter metode"
              allLabel="Semua metode"
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m] }))}
            />
            <DateFilter name="dari" label="Dari" />
            <DateFilter name="sampai" label="Sampai" />
          </Suspense>
          {canExport ? (
            <div className="sm:ml-auto">
              <ExportButton modul="pembayaran" params={params} />
            </div>
          ) : null}
        </div>
        {payments.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title={filtered ? "Tidak ada pembayaran yang cocok" : "Belum ada pembayaran"}
            description={filtered ? "Ubah kata kunci atau filter." : undefined}
            className="border-0 shadow-none"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. pembayaran</th>
                  <th>Tanggal</th>
                  <th>Customer</th>
                  <th>Metode</th>
                  <th>Referensi</th>
                  <th className="text-right">Invoice</th>
                  <th className="text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/pembayaran/${p.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {p.number}
                      </Link>
                      {p.proofPath ? (
                        <span className="badge badge-secondary ml-2" data-testid="has-proof">
                          Bukti
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap text-muted">{formatDate(p.paymentDate)}</td>
                    <td>{p.customer.name}</td>
                    <td className="whitespace-nowrap">{PAYMENT_METHOD_LABELS[p.method]}</td>
                    <td className="font-mono text-xs text-muted">{p.reference ?? "-"}</td>
                    <td className="text-right text-muted tabular-nums">{p._count.allocations}</td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrency(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={6} className="text-right text-sm text-muted">
                    Total {filtered ? "hasil filter" : "semua pembayaran"}
                  </td>
                  <td className="text-right font-semibold whitespace-nowrap tabular-nums">
                    {formatCurrency(sum._sum.amount ?? 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <Pagination basePath="/pembayaran" params={params} {...page} />
      </div>
    </div>
  );
}
