import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { SegmentManager } from "@/components/customers/segment-manager";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Segmen customer" };

export default function SegmentsPage() {
  return (
    <div className="max-w-4xl">
      <Link href="/customer" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Customer
      </Link>
      <PageHeader
        title="Segmen customer"
        subtitle="Kelompok customer untuk tab, filter, dan laporan. Urutan di sini jadi urutan tab."
      />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Segments />
      </Suspense>
    </div>
  );
}

async function Segments() {
  const { user, allowed } = await checkPageAccess("customer");
  if (!allowed) return <AccessDenied what="modul Customer" />;
  const [segments, canEdit, canDelete] = await Promise.all([
    db.customerSegment.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        color: true,
        isActive: true,
        _count: { select: { customers: true } },
      },
    }),
    hasPermission(user.role, "customer", "edit"),
    hasPermission(user.role, "customer", "delete"),
  ]);
  return (
    <SegmentManager
      canEdit={canEdit}
      canDelete={canDelete}
      segments={segments.map(({ _count, ...s }) => ({ ...s, customerCount: _count.customers }))}
    />
  );
}
