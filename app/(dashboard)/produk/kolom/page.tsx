import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { FieldManager } from "@/components/products/field-manager";
import { ProductMasterTabs } from "@/components/products/master-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { getCategoryOptions, getProductFields } from "@/lib/queries/products";

export const metadata: Metadata = { title: "Kolom produk" };

export default function ProductFieldsPage() {
  return (
    <div className="max-w-5xl">
      <Link href="/produk" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Produk
      </Link>
      <PageHeader
        title="Kolom produk"
        subtitle="Isian tambahan di formulir produk, untuk semua produk atau satu kategori."
      />
      <ProductMasterTabs active="kolom" />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Fields />
      </Suspense>
    </div>
  );
}

async function Fields() {
  const { user, allowed } = await checkPageAccess("produk");
  if (!allowed) return <AccessDenied what="modul Produk" />;
  const [fields, categories, usage, canEdit, canDelete] = await Promise.all([
    getProductFields(),
    getCategoryOptions(),
    // How many products have a value for each field.
    db.$queryRaw<{ key: string; count: number }[]>`
      SELECT k AS key, COUNT(*)::int AS count
      FROM "products", jsonb_object_keys("attributes") AS k
      GROUP BY k`,
    hasPermission(user.role, "produk", "edit"),
    hasPermission(user.role, "produk", "delete"),
  ]);
  const used = new Map(usage.map((u) => [u.key, u.count]));
  return (
    <FieldManager
      canEdit={canEdit}
      canDelete={canDelete}
      categories={categories}
      fields={fields.map(({ category, ...f }) => ({
        ...f,
        categoryName: category?.name ?? null,
        usedBy: used.get(f.id) ?? 0,
      }))}
    />
  );
}
