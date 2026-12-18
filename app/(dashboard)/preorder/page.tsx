import { CalendarClock, Plus } from "lucide-react";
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
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { PRE_ORDER_STATUS } from "@/lib/pre-order-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Preorder" };

const STATUSES = ["draft", "confirmed", "allocated", "converted", "cancelled"] as const;
const OPEN = new Set<string>(["draft", "confirmed", "allocated"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function PreOrdersPage({ searchParams }: PageProps<"/preorder">) {
  return (
    <>
      <PageHeader
        title="Preorder"
        subtitle="Pesanan barang yang belum ada stoknya, dengan DP dan perkiraan barang ada."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <PreOrderList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("preorder");
  if (!allowed || !(await hasPermission(user.role, "preorder", "create"))) return null;
  return (
    <Link href="/preorder/baru" className="btn btn-primary">
      <Plus aria-hidden />
      Buat preorder
    </Link>
  );
}

async function PreOrderList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("preorder");
  if (!allowed) return <AccessDenied what="modul Preorder" />;

  const params = await searchParams;
  const q = param(params, "q");
  const status = enumParam(params, "status", STATUSES);
  const from = param(params, "dari");
  const to = param(params, "sampai");

  const where: Prisma.PreOrderWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(status && { status }),
    ...((from && DATE_RE.test(from)) || (to && DATE_RE.test(to))
      ? {
          orderDate: {
            ...(from && DATE_RE.test(from) && { gte: toDateColumn(from) }),
            ...(to && DATE_RE.test(to) && { lte: toDateColumn(to) }),
          },
        }
      : {}),
  };

  const total = await db.preOrder.count({ where });
  const page = pagination(pageParam(params), total);
  const orders = await db.preOrder.findMany({
    where,
    orderBy: [{ orderDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      orderDate: true,
      eta: true,
      status: true,
      total: true,
      downPayment: true,
      customer: { select: { name: true } },
    },
  });
  const filtered = Boolean(q || status || from || to);
  const today = toDateColumn(jakartaToday());

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <Suspense>
          <SearchInput
            placeholder="Cari no. preorder atau customer"
            className="sm:max-w-xs sm:flex-1"
          />
          <FilterSelect
            name="status"
            label="Filter status"
            allLabel="Semua status"
            options={STATUSES.map((s) => ({ value: s, label: PRE_ORDER_STATUS[s].label }))}
          />
          <DateFilter name="dari" label="Dari" />
          <DateFilter name="sampai" label="Sampai" />
        </Suspense>
      </div>
      {orders.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={filtered ? "Tidak ada preorder yang cocok" : "Belum ada preorder"}
          description={filtered ? "Ubah kata kunci atau filter." : undefined}
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>No. preorder</th>
                <th>Tanggal</th>
                <th>Customer</th>
                <th>Perkiraan barang ada</th>
                <th>Status</th>
                <th className="text-right">DP</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const late = OPEN.has(o.status) && o.eta && o.eta < today;
                return (
                  <tr key={o.id} data-testid="preorder-row">
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/preorder/${o.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {o.number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{formatDate(o.orderDate)}</td>
                    <td>{o.customer.name}</td>
                    <td
                      className={cn("whitespace-nowrap", late ? "text-danger-text" : "text-muted")}
                    >
                      {formatDate(o.eta)}
                      {late ? <span className="block text-xs">Terlambat</span> : null}
                    </td>
                    <td>
                      <span className={cn("badge", PRE_ORDER_STATUS[o.status].badge)}>
                        {PRE_ORDER_STATUS[o.status].label}
                      </span>
                    </td>
                    <td className="text-right whitespace-nowrap text-muted tabular-nums">
                      {o.downPayment.isZero() ? "-" : formatCurrency(o.downPayment)}
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrency(o.total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/preorder" params={params} {...page} />
    </div>
  );
}
