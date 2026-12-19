"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createCustomerAction, updateCustomerAction } from "@/app/actions/customers";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, FormSection, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import type { CustomerFormValues } from "@/lib/validators/customer";

export const EMPTY_CUSTOMER: CustomerFormValues = {
  name: "",
  segmentId: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  npwp: "",
  creditLimit: "0",
  paymentTermDays: "0",
  salesId: "",
  notes: "",
};

type Props = {
  salesOptions: { id: string; fullName: string; isActive: boolean }[];
  /** Active segments, plus the customer's own segment when it was deactivated later. */
  segments: { id: string; name: string }[];
  customerId?: string;
  initial?: CustomerFormValues;
  cancelHref: string;
};

export function CustomerForm({
  salesOptions,
  segments,
  customerId,
  initial = EMPTY_CUSTOMER,
  cancelHref,
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    customerId ? updateCustomerAction : createCustomerAction,
    IDLE,
  );
  const [values, setValues] = useState(initial);
  const input = bindField(values, setValues, state);

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {customerId ? <input type="hidden" name="id" value={customerId} /> : null}

      <FormSection title="Data customer">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Nama toko / perusahaan" field="name" state={state}>
            <input {...input("name")} />
          </Field>
          <Field label="Segmen" field="segmentId" state={state}>
            <select {...input("segmentId")}>
              <option value="">Pilih segmen</option>
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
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
        <Field
          label="NPWP"
          field="npwp"
          state={state}
          optional
          hint="15 atau 16 digit. Titik dan strip boleh diketik."
          className="sm:max-w-sm"
        >
          <input {...input("npwp")} inputMode="numeric" />
        </Field>
      </FormSection>

      <FormSection title="Kredit dan sales">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Limit kredit (Rp)"
            field="creditLimit"
            state={state}
            hint="0 berarti tanpa kredit (wajib tunai)."
          >
            <input {...input("creditLimit")} type="number" inputMode="decimal" min="0" step="1" />
          </Field>
          <Field label="Termin pembayaran (hari)" field="paymentTermDays" state={state}>
            <input
              {...input("paymentTermDays")}
              type="number"
              inputMode="numeric"
              min="0"
              max="365"
              step="1"
            />
          </Field>
          <Field label="Sales" field="salesId" state={state} optional>
            <select {...input("salesId")}>
              <option value="">Tanpa sales</option>
              {salesOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                  {s.isActive ? "" : " (nonaktif)"}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Catatan" field="notes" state={state} optional>
          <textarea {...input("notes")} rows={3} />
        </Field>
      </FormSection>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">
          {customerId ? "Simpan perubahan" : "Simpan customer"}
        </SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}
