import { ArrowLeft, Pencil, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { setProductActiveAction } from "@/app/actions/products";
import { AccessDenied } from "@/components/layout/access-denied";
import { ProductPhoto } from "@/components/products/product-photo";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { StatusAction } from "@/components/ui/status-action";
import { TabLinks } from "@/components/ui/tab-links";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getProductFields } from "@/lib/queries/products";
import { asAttributes, fieldsForCategory, formatAttribute } from "@/lib/product-field-rules";
import { productPhotoSrc } from "@/lib/files";
import { type SearchParams, enumParam } from "@/lib/list-params";
import { calculateMargin, isLowStock } from "@/lib/product";
import { MOVEMENT_TYPE_LABELS, REFERENCE_TYPE_LABELS } from "@/lib/stock";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail produk" };

const TABS = ["detail", "stok", "harga"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = { detail: "Detail", stok: "Stok", harga: "Harga" };

export default function ProductDetailPage({ params, searchParams }: PageProps<"/produk/[id]">) {
  return (
    <div className="max-w-5xl">
      <Link href="/produk" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Produk
      </Link>
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <ProductDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProductDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { user, allowed } = await checkPageAccess("produk");
  if (!allowed) return <AccessDenied what="modul Produk" />;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const tab = enumParam(await searchParams, "tab", TABS) ?? "detail";

  const [product, stocks, canEdit, canDelete, fields] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: { category: { select: { name: true } }, unit: { select: { name: true } } },
    }),
    db.stock.findMany({
      where: { productId: id },
      include: { warehouse: { select: { code: true, name: true, isActive: true } } },
      orderBy: { warehouse: { code: "asc" } },
    }),
    hasPermission(user.role, "produk", "edit"),
    hasPermission(user.role, "produk", "delete"),
    getProductFields(),
  ]);
  if (!product) notFound();
  const attributes = asAttributes(product.attributes);
  const extra = fieldsForCategory(fields, product.categoryId).filter(
    (f) => attributes[f.id] !== undefined,
  );

  const activeStocks = stocks.filter((s) => s.warehouse.isActive);
  const total = activeStocks.reduce((sum, s) => sum + Number(s.quantity), 0);
  const low = isLowStock(total, product.minStock);
  const unit = product.unit.name.toLowerCase();

  return (
    <>
      <PageHeader
        title={product.name}
        subtitle={`${product.sku} · ${product.category.name}`}
        actions={
          <>
            {product.isActive ? null : <span className="badge badge-secondary">Nonaktif</span>}
            {low ? <span className="badge badge-warning">Stok rendah</span> : null}
            {canEdit ? (
              <Link href={`/produk/${id}/edit`} className="btn btn-secondary">
                <Pencil aria-hidden />
                Ubah
              </Link>
            ) : null}
          </>
        }
      />
      <TabLinks
        label="Bagian produk"
        active={tab}
        tabs={TABS.map((t) => ({
          value: t,
          label: TAB_LABELS[t],
          href: t === "detail" ? `/produk/${id}` : `/produk/${id}?tab=${t}`,
        }))}
      />

      {tab === "detail" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
          <div className="card">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Item label="SKU">
                <span className="font-mono">{product.sku}</span>
              </Item>
              <Item label="Kategori">{product.category.name}</Item>
              <Item label="Satuan">{product.unit.name}</Item>
              <Item label="Ukuran">{product.size ?? "-"}</Item>
              <Item label="Spesifikasi">{product.specification ?? "-"}</Item>
              {extra.map((f) => (
                <Item key={f.id} label={f.name}>
                  {formatAttribute(f, attributes[f.id])}
                </Item>
              ))}
              <Item label="Stok minimum">
                {formatNumber(product.minStock, { maxFractionDigits: 3 })} {unit}
              </Item>
              <Item label="Stok total">
                {formatNumber(total, { maxFractionDigits: 3 })} {unit}
              </Item>
              <Item label="Deskripsi" wide>
                {product.description ?? "-"}
              </Item>
              <Item label="Dibuat">{formatDate(product.createdAt, "datetime")}</Item>
              <Item label="Terakhir diubah">{formatDate(product.updatedAt, "datetime")}</Item>
            </dl>
          </div>
          <div className="flex flex-col gap-6">
            <ProductPhoto
              id={id}
              name={product.name}
              url={productPhotoSrc(product.photoPath)}
              canEdit={canEdit}
            />
            {canDelete ? (
              <StatusAction
                id={id}
                name={product.name}
                isActive={product.isActive}
                noun="produk"
                action={setProductActiveAction}
                deactivateHelp="Produk tidak bisa dipilih lagi di transaksi baru. Riwayat stok dan transaksinya tetap tersimpan."
                activateHelp="Produk bisa dipilih lagi di transaksi baru."
              />
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "stok" ? <StockTab productId={id} stocks={stocks} unit={unit} /> : null}

      {tab === "harga" ? (
        <PriceTab
          canSeeCost={canEdit}
          unit={unit}
          purchasePrice={product.purchasePrice}
          sellingPrice={product.sellingPrice}
        />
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

type StockRow = {
  id: string;
  quantity: Prisma.Decimal;
  reserved: Prisma.Decimal;
  warehouse: { code: string; name: string; isActive: boolean };
};

async function StockTab({
  productId,
  stocks,
  unit,
}: {
  productId: string;
  stocks: StockRow[];
  unit: string;
}) {
  const movements = await db.stockMovement.findMany({
    where: { productId },
    orderBy: { createdAt: "desc" },
    take: 15,
    include: { warehouse: { select: { code: true } }, createdBy: { select: { fullName: true } } },
  });
  const qty = (v: Prisma.Decimal | number) => formatNumber(v, { maxFractionDigits: 3 });

  return (
    <div className="flex flex-col gap-6">
      <section className="card p-0">
        <h2 className="px-4 pt-4 text-sm font-semibold text-foreground">Stok per gudang</h2>
        {stocks.length === 0 ? (
          <p className="p-4 text-sm text-muted">Belum ada stok di gudang mana pun.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Gudang</th>
                  <th className="text-right">Stok</th>
                  <th className="text-right">Dipesan</th>
                  <th className="text-right">Tersedia</th>
                </tr>
              </thead>
              <tbody>
                {stocks.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.warehouse.name}{" "}
                      <span className="font-mono text-xs text-muted">{s.warehouse.code}</span>
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {qty(s.quantity)}
                      {s.warehouse.isActive ? null : (
                        <span className="badge badge-secondary ml-2">Gudang nonaktif</span>
                      )}
                    </td>
                    <td className="text-right text-muted tabular-nums">{qty(s.reserved)}</td>
                    <td className="text-right font-medium tabular-nums">
                      {qty(Number(s.quantity) - Number(s.reserved))} {unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-0">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-sm font-semibold text-foreground">Pergerakan terakhir</h2>
          <Link
            href={`/stok/pergerakan?produk=${productId}`}
            className="text-sm text-primary-text hover:underline"
          >
            Lihat semua
          </Link>
        </div>
        {movements.length === 0 ? (
          <p className="p-4 text-sm text-muted">Belum ada pergerakan stok.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Waktu</th>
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
                      <td className="font-mono text-xs">{m.warehouse.code}</td>
                      <td className="whitespace-nowrap">{MOVEMENT_TYPE_LABELS[m.type]}</td>
                      <td
                        className={cn(
                          "text-right font-medium tabular-nums",
                          change < 0 ? "text-danger-text" : "text-success-text",
                        )}
                      >
                        {change > 0 ? "+" : ""}
                        {qty(change)}
                      </td>
                      <td className="text-right tabular-nums">{qty(m.balanceAfter)}</td>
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
      </section>
    </div>
  );
}

function PriceTab({
  canSeeCost,
  unit,
  purchasePrice,
  sellingPrice,
}: {
  canSeeCost: boolean;
  unit: string;
  purchasePrice: Prisma.Decimal;
  sellingPrice: Prisma.Decimal;
}) {
  const margin = calculateMargin(purchasePrice, sellingPrice);
  const belowCost = margin !== null && Number(margin.profit) < 0;
  const pct = (v: number | null | undefined) => (v == null ? "-" : `${v.toLocaleString("id-ID")}%`);

  return (
    <div className="card max-w-2xl">
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Item label={`Harga jual per ${unit}`}>
          <span className="text-lg font-semibold">{formatCurrency(sellingPrice)}</span>
        </Item>
        {canSeeCost ? (
          <>
            <Item label={`Harga beli per ${unit}`}>
              <span className="text-lg font-semibold">{formatCurrency(purchasePrice)}</span>
            </Item>
            <Item label="Laba per satuan">{margin ? formatCurrency(margin.profit) : "-"}</Item>
            <Item label="Margin / markup">
              {pct(margin?.marginPercent)} / {pct(margin?.markupPercent)}
            </Item>
          </>
        ) : null}
      </dl>
      {canSeeCost && belowCost ? (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-danger-soft p-3 text-sm text-danger-text">
          <TriangleAlert className="size-4" aria-hidden />
          Harga jual di bawah harga beli.
        </p>
      ) : null}
      {!canSeeCost ? (
        <p className="mt-4 text-xs text-muted">
          Harga beli dan margin hanya terlihat oleh pengelola produk.
        </p>
      ) : null}
      <p className="mt-4 text-xs text-muted">
        Harga belum termasuk PPN. PPN dihitung saat transaksi.
      </p>
    </div>
  );
}
