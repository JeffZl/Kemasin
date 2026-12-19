import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { CategoryManager } from "@/components/products/category-manager";
import { ProductMasterTabs } from "@/components/products/master-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Kategori produk" };

export default function CategoriesPage() {
  return (
    <div className="max-w-4xl">
      <Link href="/produk" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Produk
      </Link>
      <PageHeader title="Kategori produk" subtitle="Kelompok produk untuk filter dan laporan." />
      <ProductMasterTabs active="kategori" />
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <Categories />
      </Suspense>
    </div>
  );
}

async function Categories() {
  const { user, allowed } = await checkPageAccess("produk");
  if (!allowed) return <AccessDenied what="modul Produk" />;
  const [categories, canEdit, canDelete] = await Promise.all([
    db.category.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, description: true, _count: { select: { products: true } } },
    }),
    hasPermission(user.role, "produk", "edit"),
    hasPermission(user.role, "produk", "delete"),
  ]);
  return (
    <CategoryManager
      canEdit={canEdit}
      canDelete={canDelete}
      categories={categories.map(({ _count, ...c }) => ({ ...c, productCount: _count.products }))}
    />
  );
}
