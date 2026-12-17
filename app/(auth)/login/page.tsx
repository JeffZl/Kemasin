import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="card p-6">
      <h1 className="text-lg font-semibold text-foreground">Masuk ke akun Anda</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Gunakan email dan password dari admin.</p>
      <Suspense>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
