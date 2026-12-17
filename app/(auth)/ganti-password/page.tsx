import type { Metadata } from "next";
import { Suspense } from "react";
import { logoutAction } from "@/app/actions/auth";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Ganti password" };

export default function ChangePasswordPage() {
  return (
    <div className="card p-6">
      <Suspense fallback={<p className="text-sm text-muted">Memuat…</p>}>
        <ChangePasswordContent />
      </Suspense>
    </div>
  );
}

async function ChangePasswordContent() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <>
      <h1 className="text-lg font-semibold text-foreground">Ganti password</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        {user.mustChangePassword
          ? `Halo ${user.fullName}, akun Anda memakai password sementara. Buat password baru sebelum melanjutkan.`
          : "Buat password baru untuk akun Anda."}
      </p>
      <ChangePasswordForm />
      <form action={logoutAction} className="mt-4 text-center">
        <button type="submit" className="text-sm text-muted hover:text-foreground">
          Keluar
        </button>
      </form>
    </>
  );
}
