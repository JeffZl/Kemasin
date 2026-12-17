"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createSupplierAction, updateSupplierAction } from "@/app/actions/suppliers";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, FormSection, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import type { SupplierFormValues } from "@/lib/validators/supplier";

export const EMPTY_SUPPLIER: SupplierFormValues = {
  name: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  npwp: "",
  paymentTermDays: "0",
  notes: "",
};

type Props = { supplierId?: string; initial?: SupplierFormValues; cancelHref: string };

export function SupplierForm({ supplierId, initial = EMPTY_SUPPLIER, cancelHref }: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    supplierId ? updateSupplierAction : createSupplierAction,
    IDLE,
  );
  const [values, setValues] = useState(initial);
  const input = bindField(values, setValues, state);

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {supplierId ? <input type="hidden" name="id" value={supplierId} /> : null}

      <FormSection title="Data supplier">
        <Field label="Nama supplier / pabrik" field="name" state={state}>
          <input {...input("name")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nama kontak" field="contactName" state={state} optional>
            <input {...input("contactName")} />
          </Field>
          <Field label="No. telepon" field="phone" state={state} optional>
            <input {...input("phone")} type="tel" />
          </Field>
          <Field label="Email" field="email" state={state} optional>
            <input {...input("email")} type="email" />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Alamat" field="address" state={state} optional>
            <textarea {...input("address")} rows={2} />
          </Field>
          <Field label="Kota" field="city" state={state} optional>
            <input {...input("city")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="NPWP"
            field="npwp"
            state={state}
            optional
            hint="15 atau 16 digit. Titik dan strip boleh diketik."
          >
            <input {...input("npwp")} inputMode="numeric" />
          </Field>
          <Field
            label="Termin pembayaran (hari)"
            field="paymentTermDays"
            state={state}
            hint="0 berarti dibayar tunai."
          >
            <input
              {...input("paymentTermDays")}
              type="number"
              inputMode="numeric"
              min="0"
              max="365"
              step="1"
            />
          </Field>
        </div>
        <Field label="Catatan" field="notes" state={state} optional>
          <textarea {...input("notes")} rows={3} />
        </Field>
      </FormSection>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">
          {supplierId ? "Simpan perubahan" : "Simpan supplier"}
        </SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}
