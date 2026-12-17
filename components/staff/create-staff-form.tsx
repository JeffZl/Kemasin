"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createStaffAction, type TemporaryPassword } from "@/app/actions/staff";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { type ActionState, IDLE } from "@/lib/action-state";
import type { Role } from "@/lib/permissions";
import { ROLE_DESCRIPTIONS, roleOptions } from "@/lib/staff-ui";
import { TemporaryPasswordNotice } from "./temporary-password-notice";

export function CreateStaffForm({ roles }: { roles: Role[] }) {
  const [state, formAction] = useActionState<ActionState<TemporaryPassword>, FormData>(
    createStaffAction,
    IDLE,
  );
  // Controlled, so a failed submit (e.g. email already taken) keeps what was typed:
  // React resets uncontrolled fields after every form action.
  const [values, setValues] = useState({ fullName: "", email: "", phone: "", role: "" });
  const bind = (field: keyof typeof values) => ({
    value: values[field],
    onChange: (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [field]: e.target.value })),
  });

  if (state.status === "success" && state.data) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage state={state} />
        <TemporaryPasswordNotice email={state.data.email} password={state.data.temporaryPassword} />
        <div className="flex gap-2">
          <Link href="/pengaturan/staff" className="btn btn-primary">
            Selesai
          </Link>
          <Link href="/pengaturan/staff/baru" className="btn btn-secondary" prefetch={false}>
            Tambah staff lain
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div>
        <label htmlFor="fullName" className="form-label">
          Nama lengkap
        </label>
        <input
          id="fullName"
          name="fullName"
          {...bind("fullName")}
          required
          autoFocus
          className="form-input"
          aria-invalid={fieldInvalid(state, "fullName") || undefined}
          aria-describedby="fullName-error"
        />
        <FieldError state={state} name="fullName" id="fullName-error" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className="form-label">
            Email
          </label>
          <input
            id="email"
            name="email"
            {...bind("email")}
            type="email"
            required
            placeholder="nama@perusahaan.com"
            className="form-input"
            aria-invalid={fieldInvalid(state, "email") || undefined}
            aria-describedby="email-error"
          />
          <FieldError state={state} name="email" id="email-error" />
        </div>
        <div>
          <label htmlFor="phone" className="form-label">
            No. telepon <span className="font-normal text-muted">(opsional)</span>
          </label>
          <input
            id="phone"
            name="phone"
            {...bind("phone")}
            type="tel"
            placeholder="0812 3456 7890"
            className="form-input"
            aria-invalid={fieldInvalid(state, "phone") || undefined}
            aria-describedby="phone-error"
          />
          <FieldError state={state} name="phone" id="phone-error" />
        </div>
      </div>
      <RoleSelect roles={roles} invalid={fieldInvalid(state, "role")} {...bind("role")} />
      <FieldError state={state} name="role" id="role-error" />
      <p className="text-sm text-muted">
        Password sementara dibuat otomatis dan ditampilkan setelah akun dibuat.
      </p>
      <div className="flex gap-2">
        <SubmitButton pendingText="Membuat akun…">Buat akun</SubmitButton>
        <Link href="/pengaturan/staff" className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}

export function RoleSelect({
  roles,
  defaultValue,
  value,
  onChange,
  invalid,
  disabled,
}: {
  roles: Role[];
  defaultValue?: Role;
  /** Pass value + onChange to control the select. */
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <div>
      <label htmlFor="role" className="form-label">
        Role
      </label>
      <select
        id="role"
        name="role"
        required
        {...(value !== undefined ? { value, onChange } : { defaultValue: defaultValue ?? "" })}
        disabled={disabled}
        className="form-input"
        aria-invalid={invalid || undefined}
        aria-describedby="role-error role-help"
      >
        <option value="" disabled>
          Pilih role
        </option>
        {roleOptions(roles).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label} — {ROLE_DESCRIPTIONS[o.value]}
          </option>
        ))}
      </select>
      {disabled ? (
        <>
          <input type="hidden" name="role" value={defaultValue} />
          <p id="role-help" className="mt-1.5 text-xs text-muted">
            Anda tidak dapat mengubah role akun sendiri.
          </p>
        </>
      ) : null}
    </div>
  );
}
