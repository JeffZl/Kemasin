import { Bell, Building2, ChevronRight, KeyRound, Percent, Settings2, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Pengaturan" };

const LATER = [
  { icon: Settings2, title: "Umum", description: "Preferensi aplikasi." },
  { icon: Building2, title: "Perusahaan", description: "Nama, alamat, NPWP, logo." },
  { icon: Percent, title: "Pajak", description: "Tarif PPN default." },
  { icon: Bell, title: "Notifikasi", description: "Stok rendah, invoice jatuh tempo." },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Pengaturan" subtitle="Kelola akun staff dan pengaturan aplikasi." />
      <Suspense fallback={<CardSkeleton lines={3} />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  const { user, allowed } = await checkPageAccess("pengaturan");
  if (!allowed) return <AccessDenied what="Pengaturan" />;
  const canManageStaff = await hasPermission(user.role, "pengaturan", "edit");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {canManageStaff ? (
          <SettingsLink
            href="/pengaturan/staff"
            icon={Users}
            title="Staff"
            description="Buat akun, atur role, reset password, nonaktifkan akun."
          />
        ) : null}
        <SettingsLink
          href="/ganti-password"
          icon={KeyRound}
          title="Akun"
          description="Ganti password akun Anda."
        />
        {LATER.map(({ icon: Icon, title, description }) => (
          <div key={title} className="card flex items-start gap-4 opacity-70">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-hover text-muted">
              <Icon className="size-5" aria-hidden />
            </span>
            <div>
              <p className="flex items-center gap-2 font-medium text-foreground">
                {title} <span className="badge badge-secondary">Fase 6</span>
              </p>
              <p className="mt-0.5 text-sm text-muted">{description}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function SettingsLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: typeof Users;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="card group flex items-start gap-4 transition-colors hover:border-primary-500"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex-1">
        <p className="font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-sm text-muted">{description}</p>
      </div>
      <ChevronRight className="mt-2.5 size-4 text-subtle group-hover:text-foreground" aria-hidden />
    </Link>
  );
}
