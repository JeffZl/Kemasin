import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { getCategoryOptions, getProductFields, getUnitOptions } from "@/lib/queries/products";

export const metadata: Metadata = { title: "Tambah produk" };

export default function NewProductPage() {
  return (
    <div className="max-w-3xl">
      <Link href="/produk" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Produk
      </Link>
      <PageHeader
        title="Tambah produk"
        subtitle="Produk baru belum punya stok sampai ada penerimaan barang atau penyesuaian."
      />
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <NewProductForm />
      </Suspense>
    </div>
  );
}

async function NewProductForm() {
  const { allowed } = await checkPageAccess("produk", "create");
  if (!allowed) return <AccessDenied what="penambahan produk" />;
  const [categories, units, fields] = await Promise.all([
    getCategoryOptions(),
    getUnitOptions(),
    getProductFields(),
  ]);
  return (
    <div className="card">
      <ProductForm
        categories={categories}
        units={units}
        fields={fields.filter((f) => f.isActive)}
        cancelHref="/produk"
      />
    </div>
  );
}
