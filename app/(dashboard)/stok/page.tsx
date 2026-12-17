import { ClipboardCheck, Warehouse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { StockNav } from "@/components/stock/stock-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Prisma } from "@/generated/prisma/client";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { UNIT_LABELS, isLowStock } from "@/lib/product";
import { getCategoryOptions, getLowStockProductIds } from "@/lib/queries/products";
import { cn, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Stok" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["aktif", "nonaktif"] as const;

export default function StockPage({ searchParams }: PageProps<"/stok">) {
  return (
    <>
      <PageHeader
        title="Stok"
        subtitle="Stok tiap produk di setiap gudang."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <StockNav active="stok" />
      <Suspense fallback={<TableSkeleton />}>
        <StockOverview searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("stok");
  if (!allowed || !(await hasPermission(user.role, "stok", "create"))) return null;
  return (
    <Link href="/stok/penyesuaian" className="btn btn-primary">
      <ClipboardCheck aria-hidden />
      Penyesuaian stok
    </Link>
  );
}

async function StockOverview({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("stok");
  if (!allowed) return <AccessDenied what="modul Stok" />;

  const params = await searchParams;
  const q = param(params, "q");
  const kategori = param(params, "kategori");
  const categoryId = kategori && UUID_RE.test(kategori) ? kategori : undefined;
  const gudang = param(params, "gudang");
  const lowOnly = param(params, "stok") === "rendah";
  const status = enumParam(params, "status", STATUSES) ?? "aktif";

  const [allWarehouses, categories, lowIds, canAdjust] = await Promise.all([
    db.warehouse.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    getCategoryOptions(),
    lowOnly ? getLowStockProductIds() : Promise.resolve(undefined),
    hasPermission(user.role, "stok", "create"),
  ]);
  const warehouses = allWarehouses.filter((w) => !gudang || w.code === gudang);

  const where: Prisma.ProductWhereInput = {
    isActive: status === "aktif",
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
      ],
    }),
    ...(categoryId && { categoryId }),
    ...(lowIds && { id: { in: lowIds } }),
  };
  const total = await db.product.count({ where });
  const page = pagination(pageParam(params), total);
  const products = await db.product.findMany({
    where,
    orderBy: { name: "asc" },
    skip: page.skip,
    take: page.take,
    select: { id: true, sku: true, name: true, unit: true, minStock: true },
  });
  const stocks = await db.stock.findMany({
    where: {
      productId: { in: products.map((p) => p.id) },
      warehouseId: { in: allWarehouses.map((w) => w.id) },
    },
    select: { productId: true, warehouseId: true, quantity: true },
  });
  const qty = new Map(stocks.map((s) => [`${s.productId}:${s.warehouseId}`, s.quantity]));
  const zero = new Prisma.Decimal(0);
  const fmt = (v: Prisma.Decimal) => formatNumber(v, { maxFractionDigits: 3 });

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row">
        <Suspense>
          <SearchInput placeholder="Cari nama atau SKU" className="sm:max-w-xs sm:flex-1" />
          <FilterSelect
            name="gudang"
            label="Filter gudang"
            allLabel="Semua gudang"
            options={allWarehouses.map((w) => ({ value: w.code, label: w.name }))}
          />
          <FilterSelect
            name="kategori"
            label="Filter kategori"
            allLabel="Semua kategori"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <FilterSelect
            name="stok"
            label="Filter stok"
            allLabel="Semua stok"
            options={[{ value: "rendah", label: "Stok rendah" }]}
          />
          <FilterSelect
            name="status"
            label="Filter status produk"
            allLabel="Produk aktif"
            options={[{ value: "nonaktif", label: "Produk nonaktif" }]}
          />
        </Suspense>
      </div>

      {allWarehouses.length === 0 ? (
        <EmptyState
          icon={Warehouse}
          title="Belum ada gudang aktif"
          description="Tambahkan gudang di tab Gudang."
          className="border-0 shadow-none"
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Warehouse}
          title="Tidak ada produk yang cocok"
          description="Ubah kata kunci atau filter."
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Produk</th>
                {warehouses.map((w) => (
                  <th key={w.id} className="text-right" title={w.name}>
                    {w.code}
                  </th>
                ))}
                {gudang ? null : <th className="text-right">Total</th>}
                <th className="text-right">Minimum</th>
                {canAdjust ? <th className="w-px" /> : null}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const totalQty = allWarehouses.reduce(
                  (sum, w) => sum.plus(qty.get(`${p.id}:${w.id}`) ?? zero),
                  zero,
                );
                const low = isLowStock(totalQty, p.minStock);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/produk/${p.id}?tab=stok`} className="group block">
                        <span className="block font-medium text-foreground group-hover:text-primary-text">
                          {p.name}
                        </span>
                        <span className="block font-mono text-xs text-muted">
                          {p.sku} · {UNIT_LABELS[p.unit]}
                        </span>
                      </Link>
                    </td>
                    {warehouses.map((w) => {
                      const v = qty.get(`${p.id}:${w.id}`);
                      return (
                        <td key={w.id} className="text-right tabular-nums">
                          {v ? fmt(v) : <span className="text-subtle">-</span>}
                        </td>
                      );
                    })}
                    {gudang ? null : (
                      <td className={cn("text-right font-medium whitespace-nowrap tabular-nums")}>
                        {fmt(totalQty)}
                        {low ? <span className="badge badge-warning ml-2">Rendah</span> : null}
                      </td>
                    )}
                    <td className="text-right text-muted tabular-nums">{fmt(p.minStock)}</td>
                    {canAdjust ? (
                      <td>
                        <Link
                          href={`/stok/penyesuaian?produk=${p.id}${warehouses.length === 1 ? `&gudang=${warehouses[0].id}` : ""}`}
                          className="btn btn-ghost btn-sm"
                        >
                          Sesuaikan
                        </Link>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/stok" params={params} {...page} />
    </div>
  );
}
