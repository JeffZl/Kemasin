import { Plus, ShoppingCart } from "lucide-react";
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
import { getSalesOptions } from "@/lib/queries/customers";
import { SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Penjualan" };

const STATUSES = ["draft", "confirmed", "shipping", "completed", "cancelled"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function SalesOrdersPage({ searchParams }: PageProps<"/penjualan">) {
  return (
    <>
      <PageHeader
        title="Penjualan"
        subtitle="Sales order dari draft sampai selesai."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <SalesOrderList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("penjualan");
  if (!allowed || !(await hasPermission(user.role, "penjualan", "create"))) return null;
  return (
    <Link href="/penjualan/baru" className="btn btn-primary">
      <Plus aria-hidden />
      Buat SO
    </Link>
  );
}

async function SalesOrderList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("penjualan");
  if (!allowed) return <AccessDenied what="modul Penjualan" />;

  const params = await searchParams;
  const q = param(params, "q");
  const status = enumParam(params, "status", STATUSES);
  const salesParam = param(params, "sales");
  const salesId = salesParam && UUID_RE.test(salesParam) ? salesParam : undefined;
  const customerParam = param(params, "customer");
  const customerId = customerParam && UUID_RE.test(customerParam) ? customerParam : undefined;
  const from = param(params, "dari");
  const to = param(params, "sampai");

  const where: Prisma.SalesOrderWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(status && { status }),
    ...(salesId && { salesId }),
    ...(customerId && { customerId }),
    ...((from && DATE_RE.test(from)) || (to && DATE_RE.test(to))
      ? {
          orderDate: {
            ...(from && DATE_RE.test(from) && { gte: toDateColumn(from) }),
            ...(to && DATE_RE.test(to) && { lte: toDateColumn(to) }),
          },
        }
      : {}),
  };

  const [total, salesOptions] = await Promise.all([
    db.salesOrder.count({ where }),
    getSalesOptions(),
  ]);
  const page = pagination(pageParam(params), total);
  const orders = await db.salesOrder.findMany({
    where,
    orderBy: [{ orderDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      orderDate: true,
      status: true,
      total: true,
      customer: { select: { name: true } },
      sales: { select: { fullName: true } },
    },
  });
  const filtered = Boolean(q || status || salesId || customerId || from || to);

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <Suspense>
          <SearchInput placeholder="Cari no. SO atau customer" className="sm:max-w-xs sm:flex-1" />
          <FilterSelect
            name="status"
            label="Filter status"
            allLabel="Semua status"
            options={STATUSES.map((s) => ({ value: s, label: SALES_ORDER_STATUS[s].label }))}
          />
          <FilterSelect
            name="sales"
            label="Filter sales"
            allLabel="Semua sales"
            options={salesOptions.map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <DateFilter name="dari" label="Dari" />
          <DateFilter name="sampai" label="Sampai" />
        </Suspense>
      </div>
      {orders.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title={filtered ? "Tidak ada SO yang cocok" : "Belum ada sales order"}
          description={filtered ? "Ubah kata kunci atau filter." : undefined}
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>No. SO</th>
                <th>Tanggal</th>
                <th>Customer</th>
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
                      className="font-mono text-xs font-medium text-primary-text hover:underline"
                    >
                      {o.number}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(o.orderDate)}</td>
                  <td>{o.customer.name}</td>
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
      )}
      <Pagination basePath="/penjualan" params={params} {...page} />
    </div>
  );
}
