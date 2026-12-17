import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Ubah supplier" };

export default function EditSupplierPage({ params }: PageProps<"/supplier/[id]/edit">) {
  return (
    <div className="max-w-3xl">
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <EditSupplier params={params} />
      </Suspense>
    </div>
  );
}

async function EditSupplier({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("supplier", "edit");
  if (!allowed) return <AccessDenied what="pengubahan supplier" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await db.supplier.findUnique({ where: { id } });
  if (!s) notFound();

  return (
    <>
      <Link href={`/supplier/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        {s.name}
      </Link>
      <PageHeader title="Ubah supplier" subtitle={s.code} />
      <div className="card">
        <SupplierForm
          supplierId={id}
          cancelHref={`/supplier/${id}`}
          initial={{
            name: s.name,
            contactName: s.contactName ?? "",
            phone: s.phone ?? "",
            email: s.email ?? "",
            address: s.address ?? "",
            city: s.city ?? "",
            npwp: s.npwp ?? "",
            paymentTermDays: String(s.paymentTermDays),
            notes: s.notes ?? "",
          }}
        />
      </div>
    </>
  );
}
