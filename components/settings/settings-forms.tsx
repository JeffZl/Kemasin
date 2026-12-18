"use client";

import { Save } from "lucide-react";
import { type ReactNode, useActionState, useState } from "react";
import {
  saveCompanySettingsAction,
  saveGeneralSettingsAction,
  saveNotificationSettingsAction,
  saveTaxSettingsAction,
  updateAccountAction,
} from "@/app/actions/settings";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

function SettingsCard({
  title,
  description,
  action,
  readOnly,
  children,
}: {
  title: string;
  description?: string;
  action: (formData: FormData) => void;
  readOnly?: boolean;
  children: ReactNode;
}) {
  return (
    <form action={action} className="card flex max-w-3xl flex-col gap-4" noValidate>
      <div>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      <fieldset disabled={readOnly} className="flex flex-col gap-4">
        {children}
      </fieldset>
      {readOnly ? (
        <p className="text-sm text-muted">Hanya owner atau admin yang bisa mengubah ini.</p>
      ) : (
        <div>
          <SubmitButton pendingText="Menyimpan…">
            <Save aria-hidden />
            Simpan
          </SubmitButton>
        </div>
      )}
    </form>
  );
}

/** Controlled text fields bound to one settings action. */
function useSettingsForm<T extends Record<string, string>>(action: Action, initial: T) {
  const [state, formAction] = useActionState<ActionState, FormData>(action, IDLE);
  const [values, setValues] = useState(initial);
  return { state, formAction, input: bindField(values, setValues, state) };
}

function Toggle({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked: boolean;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(e) => setChecked(e.target.checked)}
        className="mt-0.5 size-4 accent-primary-600"
      />
      <span>
        <span className="text-foreground">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export function CompanySettingsForm({
  initial,
  readOnly,
}: {
  initial: { name: string; address: string; phone: string; email: string; npwp: string };
  readOnly: boolean;
}) {
  const { state, formAction, input } = useSettingsForm(saveCompanySettingsAction, initial);
  return (
    <SettingsCard
      title="Data perusahaan"
      description="Dipakai di kop invoice dan surat jalan."
      action={formAction}
      readOnly={readOnly}
    >
      <FormMessage state={state} />
      <Field label="Nama perusahaan" field="name" state={state}>
        <input {...input("name")} />
      </Field>
      <Field label="Alamat" field="address" state={state} optional>
        <textarea {...input("address")} rows={2} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Telepon" field="phone" state={state} optional>
          <input {...input("phone")} inputMode="tel" />
        </Field>
        <Field label="Email" field="email" state={state} optional>
          <input {...input("email")} type="email" />
        </Field>
        <Field label="NPWP" field="npwp" state={state} optional hint="15 atau 16 digit.">
          <input {...input("npwp")} inputMode="numeric" />
        </Field>
      </div>
    </SettingsCard>
  );
}

export function TaxSettingsForm({
  initial,
  readOnly,
}: {
  initial: { ppnRate: string; includeTaxByDefault: boolean };
  readOnly: boolean;
}) {
  const { state, formAction, input } = useSettingsForm(saveTaxSettingsAction, {
    ppnRate: initial.ppnRate,
  });
  return (
    <SettingsCard
      title="PPN"
      description="Berlaku untuk SO, PO, dan preorder baru. Dokumen lama tetap memakai tarif saat dibuat."
      action={formAction}
      readOnly={readOnly}
    >
      <FormMessage state={state} />
      <Field label="Tarif PPN (%)" field="ppnRate" state={state} className="max-w-40">
        <input {...input("ppnRate")} inputMode="decimal" />
      </Field>
      <Toggle
        name="includeTaxByDefault"
        label="Pakai PPN di dokumen baru"
        hint="Masih bisa dimatikan per dokumen."
        defaultChecked={initial.includeTaxByDefault}
      />
    </SettingsCard>
  );
}

export function GeneralSettingsForm({
  initial,
  warehouses,
  readOnly,
}: {
  initial: { defaultWarehouseId: string; defaultPaymentTermDays: string };
  warehouses: { id: string; code: string; name: string }[];
  readOnly: boolean;
}) {
  const { state, formAction, input } = useSettingsForm(saveGeneralSettingsAction, initial);
  return (
    <SettingsCard
      title="Bawaan formulir"
      description="Isian yang langsung terpilih saat membuat dokumen baru."
      action={formAction}
      readOnly={readOnly}
    >
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Gudang utama"
          field="defaultWarehouseId"
          state={state}
          optional
          hint="Terpilih di SO, PO, dan preorder baru."
        >
          <select {...input("defaultWarehouseId")}>
            <option value="">Tidak ada</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>
        </Field>
        <Field
          label="Termin customer baru (hari)"
          field="defaultPaymentTermDays"
          state={state}
          hint="0 berarti tunai."
        >
          <input {...input("defaultPaymentTermDays")} inputMode="numeric" />
        </Field>
      </div>
    </SettingsCard>
  );
}

export function NotificationSettingsForm({
  initial,
  readOnly,
}: {
  initial: { lowStock: boolean; overdueInvoices: boolean; dueSoonDays: string };
  readOnly: boolean;
}) {
  const { state, formAction, input } = useSettingsForm(saveNotificationSettingsAction, {
    dueSoonDays: initial.dueSoonDays,
  });
  return (
    <SettingsCard
      title="Notifikasi"
      description="Pengiriman lewat aplikasi, WhatsApp, dan email menyusul di Fase 8; pilihan ini sudah disimpan."
      action={formAction}
      readOnly={readOnly}
    >
      <FormMessage state={state} />
      <Toggle
        name="lowStock"
        label="Stok rendah"
        hint="Saat stok produk di bawah stok minimum."
        defaultChecked={initial.lowStock}
      />
      <Toggle
        name="overdueInvoices"
        label="Invoice jatuh tempo"
        hint="Saat invoice mendekati atau melewati jatuh tempo."
        defaultChecked={initial.overdueInvoices}
      />
      <Field
        label="Ingatkan sebelum jatuh tempo (hari)"
        field="dueSoonDays"
        state={state}
        hint="0 berarti hanya setelah lewat jatuh tempo."
        className="max-w-64"
      >
        <input {...input("dueSoonDays")} inputMode="numeric" />
      </Field>
    </SettingsCard>
  );
}

export function AccountForm({ initial }: { initial: { fullName: string; phone: string } }) {
  const { state, formAction, input } = useSettingsForm(updateAccountAction, initial);
  return (
    <SettingsCard title="Profil" action={formAction}>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama lengkap" field="fullName" state={state}>
          <input {...input("fullName")} autoComplete="name" />
        </Field>
        <Field label="Telepon" field="phone" state={state} optional>
          <input {...input("phone")} inputMode="tel" autoComplete="tel" />
        </Field>
      </div>
    </SettingsCard>
  );
}
