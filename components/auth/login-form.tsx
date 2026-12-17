"use client";

import { use, useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { IDLE } from "@/lib/action-state";

const NOTICES: Record<string, string> = {
  nonaktif: "Akun Anda dinonaktifkan. Hubungi admin untuk mengaktifkan kembali.",
};

export function LoginForm({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = use(searchParams);
  const next = typeof params.next === "string" ? params.next : "";
  const notice = typeof params.error === "string" ? NOTICES[params.error] : undefined;
  const [state, formAction] = useActionState(loginAction, IDLE);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {notice && state.status === "idle" ? (
        <FormMessage state={{ status: "error", message: notice }} />
      ) : (
        <FormMessage state={state} />
      )}
      <input type="hidden" name="next" value={next} />

      <div>
        <label htmlFor="email" className="form-label">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          placeholder="nama@perusahaan.com"
          className="form-input"
          aria-invalid={fieldInvalid(state, "email") || undefined}
          aria-describedby="email-error"
        />
        <FieldError state={state} name="email" id="email-error" />
      </div>

      <div>
        <label htmlFor="password" className="form-label">
          Password
        </label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={fieldInvalid(state, "password") || undefined}
          aria-describedby="password-error"
        />
        <FieldError state={state} name="password" id="password-error" />
      </div>

      <SubmitButton className="w-full" pendingText="Memproses…">
        Masuk
      </SubmitButton>
    </form>
  );
}
