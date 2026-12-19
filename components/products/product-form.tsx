"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { createProductAction, updateProductAction } from "@/app/actions/products";
import { FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field, FormSection, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { calculateMargin } from "@/lib/product";
import { ATTR_PREFIX, type FieldDef, fieldsForCategory } from "@/lib/product-field-rules";
import { cn, formatCurrency } from "@/lib/utils";
import type { PRODUCT_FIELDS } from "@/lib/validators/product";

export type ProductFormValues = Record<(typeof PRODUCT_FIELDS)[number], string>;

export const EMPTY_PRODUCT: ProductFormValues = {
  sku: "",
  name: "",
  categoryId: "",
  unitId: "",
  size: "",
  specification: "",
  description: "",
  purchasePrice: "",
  sellingPrice: "",
  minStock: "0",
};

type Option = { id: string; name: string };

type Props = {
  categories: Option[];
  /** Active units, plus the product's own unit when it was deactivated later. */
  units: Option[];
  /** Present when editing. */
  productId?: string;
  initial?: ProductFormValues;
  /** Active custom fields of every category; the form shows those for the chosen one. */
  fields?: FieldDef[];
  /** Current values of the custom fields, by field id, as form text. */
  initialAttributes?: Record<string, string>;
  cancelHref: string;
};

/**
 * Create/edit form. Fields are controlled so values survive a failed submit (React
 * resets uncontrolled fields after every form action) and so the margin updates live.
 */
export function ProductForm({
  categories,
  units,
  productId,
  initial = EMPTY_PRODUCT,
  fields = [],
  initialAttributes = {},
  cancelHref,
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    productId ? updateProductAction : createProductAction,
    IDLE,
  );
  const [values, setValues] = useState(initial);
  const input = bindField(values, setValues, state);
  const [attributes, setAttributes] = useState(initialAttributes);
  const extraFields = fieldsForCategory(fields, values.categoryId || null);

  const margin = calculateMargin(values.purchasePrice, values.sellingPrice);
  const belowCost = margin !== null && Number(margin.profit) < 0;

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {productId ? <input type="hidden" name="id" value={productId} /> : null}

      <FormSection title="Informasi produk">
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <Field label="SKU" field="sku" state={state} hint="Kode unik, mis. BRG-001.">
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
          <Field label="Satuan" field="unitId" state={state}>
            <select {...input("unitId")}>
              <option value="">Pilih satuan</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Ukuran"
            field="size"
            state={state}
            optional
            hint="Mis. 15 x 25 cm, 1 liter."
          >
            <input {...input("size")} />
          </Field>
        </div>
        <Field
          label="Spesifikasi"
          field="specification"
          state={state}
          optional
          hint="Detail yang penting untuk barang ini, mis. bahan, warna, merek, atau ketebalan."
        >
          <input {...input("specification")} />
        </Field>
        {extraFields.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2" data-testid="product-extra-fields">
            {extraFields.map((f) => (
              <ExtraField
                key={f.id}
                field={f}
                value={attributes[f.id] ?? ""}
                state={state}
                onChange={(v) => setAttributes((a) => ({ ...a, [f.id]: v }))}
              />
            ))}
          </div>
        ) : null}
        <Field label="Deskripsi" field="description" state={state} optional>
          <textarea {...input("description")} rows={3} />
        </Field>
      </FormSection>

      <FormSection title="Harga dan stok">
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
      </FormSection>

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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs opacity-80">{label}</p>
      <p className="mt-0.5 font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** One custom field: a text box, a number box with its suffix, or a choice list. */
function ExtraField({
  field,
  value,
  state,
  onChange,
}: {
  field: FieldDef;
  value: string;
  state: ActionState;
  onChange: (value: string) => void;
}) {
  const name = `${ATTR_PREFIX}${field.id}`;
  const common = {
    id: name,
    name,
    value,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    className: "form-input",
    "aria-invalid": fieldInvalid(state, name) || undefined,
    "aria-describedby": `${name}-error`,
  };
  return (
    <Field
      label={
        field.type === "number" && field.suffix ? `${field.name} (${field.suffix})` : field.name
      }
      field={name}
      state={state}
      optional={!field.required}
    >
      {field.type === "choice" ? (
        <select {...common}>
          <option value="">{field.required ? `Pilih ${field.name.toLowerCase()}` : "-"}</option>
          {field.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          {/* A value saved before its option was removed stays selectable. */}
          {value && !field.options.includes(value) ? <option value={value}>{value}</option> : null}
        </select>
      ) : field.type === "number" ? (
        <input {...common} inputMode="decimal" />
      ) : (
        <input {...common} />
      )}
    </Field>
  );
}
