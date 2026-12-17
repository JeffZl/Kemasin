"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions/auth";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { IDLE } from "@/lib/action-state";
import { PASSWORD_MIN } from "@/lib/validators/auth";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePasswordAction, IDLE);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div>
        <label htmlFor="password" className="form-label">
          Password baru
        </label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN}
          autoFocus
          aria-invalid={fieldInvalid(state, "password") || undefined}
          aria-describedby="password-help password-error"
        />
        <p id="password-help" className="mt-1.5 text-xs text-muted">
          Minimal {PASSWORD_MIN} karakter, berisi huruf dan angka.
        </p>
        <FieldError state={state} name="password" id="password-error" />
      </div>
      <div>
        <label htmlFor="confirmPassword" className="form-label">
          Ulangi password baru
        </label>
        <PasswordInput
          id="confirmPassword"
          name="confirmPassword"
          autoComplete="new-password"
          required
          aria-invalid={fieldInvalid(state, "confirmPassword") || undefined}
          aria-describedby="confirmPassword-error"
        />
        <FieldError state={state} name="confirmPassword" id="confirmPassword-error" />
      </div>
      <SubmitButton className="w-full" pendingText="Menyimpan…">
        Simpan password
      </SubmitButton>
    </form>
  );
}
