import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccountForm } from "@/components/settings/settings-forms";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/permissions";

export const metadata: Metadata = { title: "Akun saya" };

export default function AccountPage() {
  return (
    <>
      <PageHeader
        title="Akun saya"
        subtitle="Nama dan nomor telepon yang terlihat oleh staff lain."
      />
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const user = await requireUser();
  const profile = await db.profile.findUniqueOrThrow({
    where: { id: user.id },
    select: { fullName: true, phone: true },
  });
  return (
    <div className="flex flex-col gap-6">
      <div className="card flex max-w-3xl flex-col gap-3 text-sm sm:flex-row sm:gap-10">
        <div>
          <p className="text-xs text-muted">Email</p>
          <p className="text-foreground">{user.email}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Role</p>
          <p className="text-foreground">{ROLE_LABELS[user.role]}</p>
        </div>
        <Link href="/ganti-password" className="btn btn-secondary sm:ml-auto sm:self-center">
          <KeyRound aria-hidden />
          Ganti password
        </Link>
      </div>
      <AccountForm initial={{ fullName: profile.fullName, phone: profile.phone ?? "" }} />
    </div>
  );
}
