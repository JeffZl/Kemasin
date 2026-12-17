import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { CreateStaffForm } from "@/components/staff/create-staff-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { assignableRoles } from "@/lib/staff-rules";

export const metadata: Metadata = { title: "Tambah staff" };

export default function NewStaffPage() {
  return (
    <div className="max-w-2xl">
      <Link href="/pengaturan/staff" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Staff
      </Link>
      <PageHeader title="Tambah staff" subtitle="Buat akun baru dengan password sementara." />
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <NewStaffForm />
      </Suspense>
    </div>
  );
}

async function NewStaffForm() {
  const { user, allowed } = await checkPageAccess("pengaturan", "edit");
  if (!allowed) return <AccessDenied what="pengelolaan staff" />;
  return (
    <div className="card">
      <CreateStaffForm roles={assignableRoles(user.role)} />
    </div>
  );
}
