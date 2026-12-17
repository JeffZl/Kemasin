"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useActionState, useState } from "react";
import { createProductAction, updateProductAction } from "@/app/actions/products";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { type ActionState, IDLE } from "@/lib/action-state";
import {
  MATERIALS,
  MATERIAL_LABELS,
  PRODUCT_UNITS,
  UNIT_LABELS,
  calculateMargin,
} from "@/lib/product";
import { cn, formatCurrency } from "@/lib/utils";
import type { PRODUCT_FIELDS } from "@/lib/validators/product";

export type ProductFormValues = Record<(typeof PRODUCT_FIELDS)[number], string>;

export const EMPTY_PRODUCT: ProductFormValues = {
  sku: "",
  name: "",
  categoryId: "",
  unit: "",
  material: "",
  size: "",
  thickness: "",
  description: "",
  purchasePrice: "",
  sellingPrice: "",
  minStock: "0",
};

type Props = {
  categories: { id: string; name: string }[];
  /** Present when editing. */
  productId?: string;
  initial?: ProductFormValues;
  cancelHref: string;
};

/**
 * Create/edit form. Fields are controlled so values survive a failed submit (React
 * resets uncontrolled fields after every form action) and so the margin updates live.
 */
export function ProductForm({ categories, productId, initial = EMPTY_PRODUCT, cancelHref }: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    productId ? updateProductAction : createProductAction,
    IDLE,
  );
  const [values, setValues] = useState(initial);
  const set = (field: keyof ProductFormValues) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [field]: e.target.value }));

  const input = (field: keyof ProductFormValues) => ({
    id: field,
    name: field,
    value: values[field],
    onChange: set(field),
    className: "form-input",
    "aria-invalid": fieldInvalid(state, field) || undefined,
    "aria-describedby": `${field}-error`,
  });

  const margin = calculateMargin(values.purchasePrice, values.sellingPrice);
  const belowCost = margin !== null && Number(margin.profit) < 0;

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {productId ? <input type="hidden" name="id" value={productId} /> : null}

      <Section title="Informasi produk">
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <Field label="SKU" field="sku" state={state} hint="Kode unik, mis. KRS-HTM-24.">
            <input {...input("sku")} autoCapitalize="characters" className="form-input uppercase" />
          </Field>
          <Field label="Nama produk" field="name" state={state}>
            <input {...input("name")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Kategori" field="categoryId" state={state}>
            <select {...input("categoryId")}>
              <option value="">Pilih kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Satuan" field="unit" state={state}>
            <select {...input("unit")}>
              <option value="">Pilih satuan</option>
              {PRODUCT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {UNIT_LABELS[u]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Bahan" field="material" state={state} optional>
            <select {...input("material")}>
              <option value="">-</option>
              {MATERIALS.map((m) => (
                <option key={m} value={m}>
                  {MATERIAL_LABELS[m]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ukuran" field="size" state={state} optional hint="Mis. 15 x 25 cm.">
            <input {...input("size")} />
          </Field>
          <Field label="Ketebalan (mikron)" field="thickness" state={state} optional>
            <input {...input("thickness")} type="number" inputMode="decimal" min="0" step="0.01" />
          </Field>
        </div>
        <Field label="Deskripsi" field="description" state={state} optional>
          <textarea {...input("description")} rows={3} />
        </Field>
      </Section>

      <Section title="Harga dan stok">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Harga beli (Rp)" field="purchasePrice" state={state}>
            <input
              {...input("purchasePrice")}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
            />
          </Field>
          <Field label="Harga jual (Rp)" field="sellingPrice" state={state}>
            <input
              {...input("sellingPrice")}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
            />
          </Field>
          <Field
            label="Stok minimum"
            field="minStock"
            state={state}
            hint="Di bawah angka ini, produk ditandai stok rendah."
          >
            <input {...input("minStock")} type="number" inputMode="decimal" min="0" step="0.001" />
          </Field>
        </div>
        <div
          data-testid="margin-preview"
          className={cn(
            "grid gap-3 rounded-lg p-4 text-sm sm:grid-cols-3",
            belowCost ? "bg-danger-soft text-danger-text" : "bg-surface-muted",
          )}
          aria-live="polite"
        >
          <Stat label="Laba per satuan" value={margin ? formatCurrency(margin.profit) : "-"} />
          <Stat label="Margin" value={percent(margin?.marginPercent)} />
          <Stat label="Markup" value={percent(margin?.markupPercent)} />
          {belowCost ? (
            <p className="flex items-center gap-2 font-medium sm:col-span-3">
              <TriangleAlert className="size-4" aria-hidden />
              Harga jual di bawah harga beli.
            </p>
          ) : null}
        </div>
      </Section>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">
          {productId ? "Simpan perubahan" : "Simpan produk"}
        </SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}

function percent(value: number | null | undefined) {
  return value === null || value === undefined
    ? "-"
    : `${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 text-sm font-semibold text-foreground">{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({
  label,
  field,
  state,
  optional,
  hint,
  children,
}: {
  label: string;
  field: string;
  state: ActionState;
  optional?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={field} className="form-label">
        {label}
        {optional ? <span className="font-normal text-muted"> (opsional)</span> : null}
      </label>
      {children}
      {hint && !fieldInvalid(state, field) ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
      <FieldError state={state} name={field} id={`${field}-error`} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs opacity-80">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
    </div>
  );
}
