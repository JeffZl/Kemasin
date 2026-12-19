import { Plus, Truck } from "lucide-react";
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
import { PURCHASE_ORDER_STATUSES, purchaseOrderFilter } from "@/lib/list-filters";

const STATUSES = PURCHASE_ORDER_STATUSES;
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { type SearchParams, pageParam, pagination } from "@/lib/list-params";
import { OPEN_PO_STATUSES, PURCHASE_ORDER_STATUS } from "@/lib/purchase-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Pembelian" };

export default function PurchaseOrdersPage({ searchParams }: PageProps<"/pembelian">) {
  return (
    <>
      <PageHeader
        title="Pembelian"
        subtitle="Purchase order ke supplier dan penerimaan barang."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <PurchaseOrderList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("pembelian");
  if (!allowed || !(await hasPermission(user.role, "pembelian", "create"))) return null;
  return (
    <Link href="/pembelian/baru" className="btn btn-primary">
      <Plus aria-hidden />
      Buat PO
    </Link>
  );
}

async function PurchaseOrderList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("pembelian");
  if (!allowed) return <AccessDenied what="modul Pembelian" />;

  const params = await searchParams;
  const canExport = await hasPermission(user.role, "pembelian", "export");
  const { where, filtered } = purchaseOrderFilter(params);

  const [total, suppliers] = await Promise.all([
    db.purchaseOrder.count({ where }),
    db.supplier.findMany({
      where: { purchaseOrders: { some: {} } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const page = pagination(pageParam(params), total);
  const orders = await db.purchaseOrder.findMany({
    where,
    orderBy: [{ orderDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      orderDate: true,
      expectedDate: true,
      status: true,
      total: true,
      supplier: { select: { name: true } },
      warehouse: { select: { code: true } },
    },
  });
  const today = toDateColumn(jakartaToday());
  const open: readonly string[] = OPEN_PO_STATUSES;

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <Suspense>
          <SearchInput placeholder="Cari no. PO atau supplier" className="sm:max-w-xs sm:flex-1" />
          <FilterSelect
            name="status"
            label="Filter status"
            allLabel="Semua status"
            options={STATUSES.map((s) => ({ value: s, label: PURCHASE_ORDER_STATUS[s].label }))}
          />
          <FilterSelect
            name="supplier"
            label="Filter supplier"
            allLabel="Semua supplier"
            options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
          />
          <DateFilter name="dari" label="Dari" />
          <DateFilter name="sampai" label="Sampai" />
        </Suspense>
        {canExport ? (
          <div className="sm:ml-auto">
            <ExportButton modul="pembelian" params={params} />
          </div>
        ) : null}
      </div>
      {orders.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={filtered ? "Tidak ada PO yang cocok" : "Belum ada purchase order"}
          description={filtered ? "Ubah kata kunci atau filter." : undefined}
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>No. PO</th>
                <th>Tanggal</th>
                <th>Supplier</th>
                <th>Gudang</th>
                <th>Perkiraan tiba</th>
                <th>Status</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const late = open.includes(o.status) && o.expectedDate && o.expectedDate < today;
                return (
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
                    <td>{o.supplier.name}</td>
                    <td className="font-mono text-xs">{o.warehouse.code}</td>
                    <td
                      className={cn("whitespace-nowrap", late ? "text-danger-text" : "text-muted")}
                    >
                      {formatDate(o.expectedDate)}
                      {late ? <span className="block text-xs">Terlambat</span> : null}
                    </td>
                    <td>
                      <span className={cn("badge", PURCHASE_ORDER_STATUS[o.status].badge)}>
                        {PURCHASE_ORDER_STATUS[o.status].label}
                      </span>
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
      <Pagination basePath="/pembelian" params={params} {...page} />
    </div>
  );
}
