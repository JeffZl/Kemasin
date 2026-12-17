import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";

export const metadata: Metadata = { title: "Tambah supplier" };

export default function NewSupplierPage() {
  return (
    <div className="max-w-3xl">
      <Link href="/supplier" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Supplier
      </Link>
      <PageHeader title="Tambah supplier" subtitle="Kode supplier dibuat otomatis." />
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <NewSupplierForm />
      </Suspense>
    </div>
  );
}

async function NewSupplierForm() {
  const { allowed } = await checkPageAccess("supplier", "create");
  if (!allowed) return <AccessDenied what="penambahan supplier" />;
  return (
    <div className="card">
      <SupplierForm cancelHref="/supplier" />
    </div>
  );
}
