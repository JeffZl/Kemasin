import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { asAttributes, attributeInput } from "@/lib/product-field-rules";
import { getCategoryOptions, getProductFields, getUnitOptions } from "@/lib/queries/products";

export const metadata: Metadata = { title: "Ubah produk" };

export default function EditProductPage({ params }: PageProps<"/produk/[id]/edit">) {
  return (
    <div className="max-w-3xl">
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <EditProduct params={params} />
      </Suspense>
    </div>
  );
}

async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("produk", "edit");
  if (!allowed) return <AccessDenied what="pengubahan produk" />;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const product = await db.product.findUnique({ where: { id } });
  if (!product) notFound();
  const [categories, units, fields] = await Promise.all([
    getCategoryOptions(),
    getUnitOptions(product.unitId),
    getProductFields(),
  ]);
  const attributes = asAttributes(product.attributes);

  return (
    <>
      <Link href={`/produk/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        {product.name}
      </Link>
      <PageHeader title="Ubah produk" subtitle={product.sku} />
      <div className="card">
        <ProductForm
          categories={categories}
          units={units}
          fields={fields.filter((f) => f.isActive)}
          initialAttributes={Object.fromEntries(
            Object.entries(attributes).map(([k, v]) => [k, attributeInput(v)]),
          )}
          productId={product.id}
          cancelHref={`/produk/${id}`}
          initial={{
            sku: product.sku,
            name: product.name,
            categoryId: product.categoryId,
            unitId: product.unitId,
            size: product.size ?? "",
            specification: product.specification ?? "",
            description: product.description ?? "",
            purchasePrice: product.purchasePrice.toString(),
            sellingPrice: product.sellingPrice.toString(),
            minStock: product.minStock.toString(),
          }}
        />
      </div>
    </>
  );
}
