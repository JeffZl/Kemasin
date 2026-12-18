import { Plus, Undo2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { DateFilter } from "@/components/ui/date-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDateColumn } from "@/lib/dates";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { RETURN_STATUS, RETURN_TYPE_LABELS } from "@/lib/return-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Retur" };

const TYPES = ["customer", "supplier"] as const;
const STATUSES = ["draft", "completed", "rejected"] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function ReturnsPage({ searchParams }: PageProps<"/retur">) {
  return (
    <>
      <PageHeader
        title="Retur"
        subtitle="Barang kembali dari customer dan barang dikembalikan ke supplier."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <ReturnList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("retur");
  if (!allowed || !(await hasPermission(user.role, "retur", "create"))) return null;
  const canSupplier = await hasPermission(user.role, "pembelian", "view");
  return (
    <>
      {canSupplier ? (
        <Link href="/retur/baru?jenis=supplier" className="btn btn-secondary">
          Retur ke supplier
        </Link>
      ) : null}
      <Link href="/retur/baru?jenis=customer" className="btn btn-primary">
        <Plus aria-hidden />
        Retur customer
      </Link>
    </>
  );
}

async function ReturnList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("retur");
  if (!allowed) return <AccessDenied what="modul Retur" />;

  const params = await searchParams;
  const q = param(params, "q");
  const type = enumParam(params, "jenis", TYPES);
  const status = enumParam(params, "status", STATUSES);
  const from = param(params, "dari");
  const to = param(params, "sampai");

  const where: Prisma.ReturnWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
        { supplier: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(type && { type }),
    ...(status && { status }),
    ...((from && DATE_RE.test(from)) || (to && DATE_RE.test(to))
      ? {
          returnDate: {
            ...(from && DATE_RE.test(from) && { gte: toDateColumn(from) }),
            ...(to && DATE_RE.test(to) && { lte: toDateColumn(to) }),
          },
        }
      : {}),
  };

  const total = await db.return.count({ where });
  const page = pagination(pageParam(params), total);
  const returns = await db.return.findMany({
    where,
    orderBy: [{ returnDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      type: true,
      status: true,
      returnDate: true,
      reason: true,
      totalAmount: true,
      customer: { select: { name: true } },
      supplier: { select: { name: true } },
      salesOrder: { select: { number: true } },
      purchaseOrder: { select: { number: true } },
    },
  });
  const filtered = Boolean(q || type || status || from || to);

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <Suspense>
          <SearchInput
            placeholder="Cari no. retur, customer, atau supplier"
            className="sm:max-w-xs sm:flex-1"
          />
          <FilterSelect
            name="jenis"
            label="Filter jenis"
            allLabel="Semua jenis"
            options={TYPES.map((t) => ({ value: t, label: RETURN_TYPE_LABELS[t] }))}
          />
          <FilterSelect
            name="status"
            label="Filter status"
            allLabel="Semua status"
            options={STATUSES.map((s) => ({ value: s, label: RETURN_STATUS[s].label }))}
          />
          <DateFilter name="dari" label="Dari" />
          <DateFilter name="sampai" label="Sampai" />
        </Suspense>
      </div>
      {returns.length === 0 ? (
        <EmptyState
          icon={Undo2}
          title={filtered ? "Tidak ada retur yang cocok" : "Belum ada retur"}
          description={filtered ? "Ubah kata kunci atau filter." : undefined}
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>No. retur</th>
                <th>Tanggal</th>
                <th>Jenis</th>
                <th>Customer / supplier</th>
                <th>Dokumen asal</th>
                <th>Status</th>
                <th className="text-right">Nilai</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id} data-testid="return-row">
                  <td className="whitespace-nowrap">
                    <Link
                      href={`/retur/${r.id}`}
                      className="font-mono text-xs font-medium text-primary-text hover:underline"
                    >
                      {r.number}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(r.returnDate)}</td>
                  <td className="whitespace-nowrap">{RETURN_TYPE_LABELS[r.type]}</td>
                  <td>
                    {r.customer?.name ?? r.supplier?.name ?? "-"}
                    <span className="block max-w-64 truncate text-xs text-muted">{r.reason}</span>
                  </td>
                  <td className="font-mono text-xs whitespace-nowrap">
                    {r.salesOrder?.number ?? r.purchaseOrder?.number ?? "-"}
                  </td>
                  <td>
                    <span className={cn("badge", RETURN_STATUS[r.status].badge)}>
                      {RETURN_STATUS[r.status].label}
                    </span>
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                    {formatCurrency(r.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/retur" params={params} {...page} />
    </div>
  );
}
