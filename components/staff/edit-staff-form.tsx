"use client";

import { useActionState } from "react";
import { updateStaffAction } from "@/app/actions/staff";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import type { Role } from "@/lib/permissions";
import { RoleSelect } from "./create-staff-form";

type Props = {
  staff: { id: string; fullName: string; email: string; phone: string | null; role: Role };
  roles: Role[];
  isSelf: boolean;
};

export function EditStaffForm({ staff, roles, isSelf }: Props) {
  const [state, formAction] = useActionState(updateStaffAction, IDLE);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="id" value={staff.id} />
      <div>
        <label htmlFor="email" className="form-label">
          Email
        </label>
        <input id="email" value={staff.email} readOnly disabled className="form-input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="fullName" className="form-label">
            Nama lengkap
          </label>
          <input
            id="fullName"
            name="fullName"
            defaultValue={staff.fullName}
            required
            className="form-input"
            aria-invalid={fieldInvalid(state, "fullName") || undefined}
            aria-describedby="fullName-error"
          />
          <FieldError state={state} name="fullName" id="fullName-error" />
        </div>
        <div>
          <label htmlFor="phone" className="form-label">
            No. telepon <span className="font-normal text-muted">(opsional)</span>
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            defaultValue={staff.phone ?? ""}
            className="form-input"
            aria-invalid={fieldInvalid(state, "phone") || undefined}
            aria-describedby="phone-error"
          />
          <FieldError state={state} name="phone" id="phone-error" />
        </div>
      </div>
      <RoleSelect
        roles={roles}
        defaultValue={staff.role}
        disabled={isSelf}
        invalid={fieldInvalid(state, "role")}
      />
      <FieldError state={state} name="role" id="role-error" />
      <div>
        <SubmitButton pendingText="Menyimpan…">Simpan perubahan</SubmitButton>
      </div>
    </form>
  );
}
