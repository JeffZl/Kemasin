import { Package, Plus, Tags } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { ProductThumb } from "@/components/products/product-thumb";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import {
  MATERIALS,
  MATERIAL_LABELS,
  UNIT_LABELS,
  calculateMargin,
  isLowStock,
} from "@/lib/product";
import { getCategoryOptions, getLowStockProductIds, getStockTotals } from "@/lib/queries/products";
import { formatCurrency, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Produk" };

const STATUSES = ["aktif", "nonaktif"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ProductsPage({ searchParams }: PageProps<"/produk">) {
  return (
    <>
      <PageHeader
        title="Produk"
        subtitle="Daftar produk, harga, dan stok total."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <ProductList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("produk");
  if (!allowed) return null;
  const [canCreate, canEdit] = await Promise.all([
    hasPermission(user.role, "produk", "create"),
    hasPermission(user.role, "produk", "edit"),
  ]);
  return (
    <>
      <Link href="/produk/kategori" className="btn btn-secondary">
        <Tags aria-hidden />
        {canEdit ? "Kelola kategori" : "Kategori"}
      </Link>
      {canCreate ? (
        <Link href="/produk/baru" className="btn btn-primary">
          <Plus aria-hidden />
          Tambah produk
        </Link>
      ) : null}
    </>
  );
}

async function ProductList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("produk");
  if (!allowed) return <AccessDenied what="modul Produk" />;

  const params = await searchParams;
  const q = param(params, "q");
  const kategori = param(params, "kategori");
  const categoryId = kategori && UUID_RE.test(kategori) ? kategori : undefined;
  const material = enumParam(params, "bahan", MATERIALS);
  const status = enumParam(params, "status", STATUSES);
  const lowOnly = param(params, "stok") === "rendah";

  const [categories, canSeeCost, lowIds] = await Promise.all([
    getCategoryOptions(),
    hasPermission(user.role, "produk", "edit"),
    lowOnly ? getLowStockProductIds() : Promise.resolve(undefined),
  ]);

  const where: Prisma.ProductWhereInput = {
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
      ],
    }),
    ...(categoryId && { categoryId }),
    ...(material && { material }),
    ...(status && { isActive: status === "aktif" }),
    ...(lowIds && { id: { in: lowIds } }),
  };

  const total = await db.product.count({ where });
  const page = pagination(pageParam(params), total);
  const products = await db.product.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      sku: true,
      name: true,
      unit: true,
      purchasePrice: true,
      sellingPrice: true,
      minStock: true,
      isActive: true,
      photoPath: true,
      category: { select: { name: true } },
    },
  });
  const stock = await getStockTotals(products.map((p) => p.id));
  const filtered = Boolean(q || categoryId || material || status || lowOnly);

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row">
        <Suspense>
          <SearchInput placeholder="Cari nama atau SKU" className="sm:max-w-xs sm:flex-1" />
          <FilterSelect
            name="kategori"
            label="Filter kategori"
            allLabel="Semua kategori"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
          <FilterSelect
            name="bahan"
            label="Filter bahan"
            allLabel="Semua bahan"
            options={MATERIALS.map((m) => ({ value: m, label: MATERIAL_LABELS[m] }))}
          />
          <FilterSelect
            name="stok"
            label="Filter stok"
            allLabel="Semua stok"
            options={[{ value: "rendah", label: "Stok rendah" }]}
          />
          <FilterSelect
            name="status"
            label="Filter status"
            allLabel="Semua status"
            options={[
              { value: "aktif", label: "Aktif" },
              { value: "nonaktif", label: "Nonaktif" },
            ]}
          />
        </Suspense>
      </div>

      {products.length === 0 ? (
        <EmptyState
          icon={Package}
          title={filtered ? "Tidak ada produk yang cocok" : "Belum ada produk"}
          description={filtered ? "Ubah kata kunci atau filter pencarian." : undefined}
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Produk</th>
                <th>Kategori</th>
                <th className="text-right">Harga jual</th>
                {canSeeCost ? <th className="text-right">Harga beli</th> : null}
                {canSeeCost ? <th className="text-right">Margin</th> : null}
                <th className="text-right">Stok</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const qty = stock.get(p.id) ?? 0;
                const margin = canSeeCost ? calculateMargin(p.purchasePrice, p.sellingPrice) : null;
                const low = isLowStock(qty, p.minStock);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/produk/${p.id}`} className="group flex items-center gap-3">
                        <ProductThumb path={p.photoPath} />
                        <span className="min-w-0">
                          <span className="block font-medium text-foreground group-hover:text-primary-text">
                            {p.name}
                          </span>
                          <span className="block font-mono text-xs text-muted">{p.sku}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{p.category.name}</td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrency(p.sellingPrice)}
                      <span className="text-xs text-muted">
                        {" "}
                        /{UNIT_LABELS[p.unit].toLowerCase()}
                      </span>
                    </td>
                    {canSeeCost ? (
                      <td className="text-right whitespace-nowrap text-muted tabular-nums">
                        {formatCurrency(p.purchasePrice)}
                      </td>
                    ) : null}
                    {canSeeCost ? (
                      <td
                        className={
                          margin && Number(margin.profit) < 0
                            ? "text-right text-danger-text tabular-nums"
                            : "text-right tabular-nums"
                        }
                      >
                        {margin?.marginPercent == null
                          ? "-"
                          : `${margin.marginPercent.toLocaleString("id-ID")}%`}
                      </td>
                    ) : null}
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatNumber(qty, { maxFractionDigits: 3 })}
                      {low ? <span className="badge badge-warning ml-2">Rendah</span> : null}
                    </td>
                    <td>
                      {p.isActive ? (
                        <span className="badge badge-success">Aktif</span>
                      ) : (
                        <span className="badge badge-secondary">Nonaktif</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/produk" params={params} {...page} />
    </div>
  );
}
