import { Plus, ShoppingCart } from "lucide-react";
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
import { SALES_ORDER_STATUSES, salesOrderFilter } from "@/lib/list-filters";

const STATUSES = SALES_ORDER_STATUSES;
import { type SearchParams, pageParam, pagination } from "@/lib/list-params";
import { getSalesOptions } from "@/lib/queries/customers";
import { SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Penjualan" };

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
  const { user, allowed } = await checkPageAccess("penjualan");
  if (!allowed) return <AccessDenied what="modul Penjualan" />;

  const params = await searchParams;
  const canExport = await hasPermission(user.role, "penjualan", "export");
  const { where, filtered } = salesOrderFilter(params);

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
        {canExport ? (
          <div className="sm:ml-auto">
            <ExportButton modul="penjualan" params={params} />
          </div>
        ) : null}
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
