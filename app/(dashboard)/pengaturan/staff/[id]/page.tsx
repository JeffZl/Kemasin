import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { EditStaffForm } from "@/components/staff/edit-staff-form";
import { StaffAccountActions } from "@/components/staff/staff-account-actions";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/permissions";
import { assignableRoles, canManage, staffChangeError } from "@/lib/staff-rules";
import { ROLE_BADGE } from "@/lib/staff-ui";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Detail staff" };

export default function StaffDetailPage({ params }: PageProps<"/pengaturan/staff/[id]">) {
  return (
    <div className="max-w-3xl">
      <Link href="/pengaturan/staff" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Staff
      </Link>
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <StaffDetail params={params} />
      </Suspense>
    </div>
  );
}

async function StaffDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("pengaturan", "edit");
  if (!allowed) return <AccessDenied what="pengelolaan staff" />;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const staff = await db.profile.findUnique({ where: { id } });
  if (!staff) notFound();

  const isSelf = staff.id === user.id;
  const manageable = canManage(user, staff);

  return (
    <>
      <PageHeader
        title={staff.fullName}
        subtitle={`Dibuat ${formatDate(staff.createdAt, "long")}`}
        actions={
          <div className="flex gap-2">
            <span className={`badge ${ROLE_BADGE[staff.role]}`}>{ROLE_LABELS[staff.role]}</span>
            {staff.isActive ? (
              <span className="badge badge-success">Aktif</span>
            ) : (
              <span className="badge badge-danger">Nonaktif</span>
            )}
          </div>
        }
      />

      {manageable ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="card">
            <h2 className="mb-4 text-sm font-semibold text-foreground">Data staff</h2>
            <EditStaffForm staff={staff} roles={assignableRoles(user.role)} isSelf={isSelf} />
          </div>
          <div className="card">
            <StaffAccountActions
              staffId={staff.id}
              name={staff.fullName}
              isActive={staff.isActive}
              resetBlocked={staffChangeError(user, staff, "reset-password")}
              deactivateBlocked={staffChangeError(user, staff, "deactivate")}
            />
          </div>
        </div>
      ) : (
        <div className="card text-sm text-muted">Hanya owner yang dapat mengubah akun owner.</div>
      )}
    </>
  );
}
