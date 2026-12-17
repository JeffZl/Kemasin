import { History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { StockNav } from "@/components/stock/stock-nav";
import { DateFilter } from "@/components/ui/date-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  type SearchParams,
  dateParam,
  enumParam,
  pageParam,
  pagination,
  param,
  withParams,
} from "@/lib/list-params";
import { MOVEMENT_TYPE_LABELS, REFERENCE_TYPE_LABELS } from "@/lib/stock";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Pergerakan stok" };

const TYPES = ["in", "out", "adjustment", "transfer_in", "transfer_out"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function MovementsPage({ searchParams }: PageProps<"/stok/pergerakan">) {
  return (
    <>
      <PageHeader title="Stok" subtitle="Buku besar stok: setiap perubahan dan sumbernya." />
      <StockNav active="pergerakan" />
      <Suspense fallback={<TableSkeleton />}>
        <Movements searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Movements({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("stok");
  if (!allowed) return <AccessDenied what="modul Stok" />;

  const params = await searchParams;
  const q = param(params, "q");
  const produk = param(params, "produk");
  const productId = produk && UUID_RE.test(produk) ? produk : undefined;
  const gudang = param(params, "gudang");
  const type = enumParam(params, "jenis", TYPES);
  const from = dateParam(params, "dari");
  const to = dateParam(params, "sampai", { end: true });

  const [warehouses, product] = await Promise.all([
    db.warehouse.findMany({ orderBy: { code: "asc" }, select: { code: true, name: true } }),
    productId ? db.product.findUnique({ where: { id: productId }, select: { name: true } }) : null,
  ]);

  const where: Prisma.StockMovementWhereInput = {
    ...(productId && { productId }),
    ...(q && {
      product: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } },
        ],
      },
    }),
    ...(gudang && { warehouse: { code: gudang } }),
    ...(type && { type }),
    ...((from || to) && { createdAt: { ...(from && { gte: from }), ...(to && { lt: to }) } }),
  };
  const total = await db.stockMovement.count({ where });
  const page = pagination(pageParam(params), total);
  const movements = await db.stockMovement.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: page.skip,
    take: page.take,
    include: {
      product: { select: { id: true, name: true, sku: true } },
      warehouse: { select: { code: true } },
      createdBy: { select: { fullName: true } },
    },
  });
  const fmt = (v: Prisma.Decimal | number) => formatNumber(v, { maxFractionDigits: 3 });

  return (
    <div className="card p-0">
      {product ? (
        <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-muted px-4 py-2.5 text-sm">
          <span>
            Produk: <span className="font-medium text-foreground">{product.name}</span>
          </span>
          <Link
            href={`/stok/pergerakan${withParams(params, { produk: undefined, page: undefined })}`}
            className="text-primary-text hover:underline"
          >
            Semua produk
          </Link>
        </div>
      ) : null}
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <Suspense>
          {product ? null : (
            <SearchInput placeholder="Cari produk atau SKU" className="sm:max-w-xs sm:flex-1" />
          )}
          <FilterSelect
            name="gudang"
            label="Filter gudang"
            allLabel="Semua gudang"
            options={warehouses.map((w) => ({ value: w.code, label: w.name }))}
          />
          <FilterSelect
            name="jenis"
            label="Filter jenis"
            allLabel="Semua jenis"
            options={TYPES.map((t) => ({ value: t, label: MOVEMENT_TYPE_LABELS[t] }))}
          />
          <DateFilter name="dari" label="Dari" />
          <DateFilter name="sampai" label="Sampai" />
        </Suspense>
      </div>

      {movements.length === 0 ? (
        <EmptyState
          icon={History}
          title="Tidak ada pergerakan stok"
          description="Ubah filter atau rentang tanggal."
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Produk</th>
                <th>Gudang</th>
                <th>Jenis</th>
                <th className="text-right">Perubahan</th>
                <th className="text-right">Saldo</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => {
                const change = Number(m.quantityChange);
                return (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap text-muted">
                      {formatDate(m.createdAt, "datetime")}
                    </td>
                    <td>
                      <Link
                        href={`/produk/${m.product.id}?tab=stok`}
                        className="font-medium text-foreground hover:text-primary-text"
                      >
                        {m.product.name}
                      </Link>
                      <span className="block font-mono text-xs text-muted">{m.product.sku}</span>
                    </td>
                    <td className="font-mono text-xs">{m.warehouse.code}</td>
                    <td className="whitespace-nowrap">{MOVEMENT_TYPE_LABELS[m.type]}</td>
                    <td
                      className={cn(
                        "text-right font-medium tabular-nums",
                        change < 0 ? "text-danger-text" : "text-success-text",
                      )}
                    >
                      {change > 0 ? "+" : ""}
                      {fmt(change)}
                    </td>
                    <td className="text-right tabular-nums">{fmt(m.balanceAfter)}</td>
                    <td className="text-muted">
                      {m.note ?? REFERENCE_TYPE_LABELS[m.referenceType]}
                      {m.createdBy ? (
                        <span className="block text-xs">oleh {m.createdBy.fullName}</span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/stok/pergerakan" params={params} {...page} />
    </div>
  );
}
