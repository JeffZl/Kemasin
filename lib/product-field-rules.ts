/**
 * Custom product fields: which apply to a product, how their values are checked and
 * shown. Pure, so it is unit tested; the server and the product form share it.
 */
import type { ProductFieldType } from "@/generated/prisma/enums";
import { formatNumber } from "@/lib/utils";

export type { ProductFieldType };

export const FIELD_TYPE_LABELS: Record<ProductFieldType, string> = {
  text: "Teks",
  number: "Angka",
  choice: "Pilihan",
};

export type FieldDef = {
  id: string;
  name: string;
  type: ProductFieldType;
  options: string[];
  suffix: string | null;
  required: boolean;
  categoryId: string | null;
  isActive: boolean;
};

export type AttributeValue = string | number;
export type Attributes = Record<string, AttributeValue>;

/** Form inputs are named "attr.<field id>". */
export const ATTR_PREFIX = "attr.";

/** Active fields for a product in this category: the all-category ones plus its own. */
export function fieldsForCategory<F extends FieldDef>(
  fields: readonly F[],
  categoryId: string | null,
) {
  return fields.filter(
    (f) =>
      f.isActive && (f.categoryId === null || (categoryId !== null && f.categoryId === categoryId)),
  );
}

/**
 * "2,5" and "2.5" are both 2.5. Thousands separators are refused rather than guessed:
 * "1.000" could mean one or one thousand.
 */
export function parseNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (/^-?\d{1,3}(\.\d{3})+$/.test(trimmed)) return null;
  const v = trimmed.replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

type ParseResult = { ok: true; values: Attributes } | { ok: false; errors: Record<string, string> };

const TEXT_MAX = 200;

/**
 * Checks the submitted values of the fields that apply. Empty optional fields are left
 * out; values of fields that don't apply are dropped.
 */
export function parseAttributes(
  fields: readonly FieldDef[],
  raw: Record<string, string>,
): ParseResult {
  const values: Attributes = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const input = (raw[f.id] ?? "").trim();
    if (input === "") {
      if (f.required) errors[f.id] = `${f.name} wajib diisi.`;
      continue;
    }
    if (f.type === "number") {
      const n = parseNumber(input);
      if (n === null) {
        errors[f.id] = `${f.name} harus berupa angka tanpa titik ribuan, mis. 1000 atau 2,5.`;
      } else values[f.id] = n;
    } else if (f.type === "choice") {
      if (f.options.includes(input)) values[f.id] = input;
      else errors[f.id] = `Pilih ${f.name.toLowerCase()} dari daftar.`;
    } else if (input.length > TEXT_MAX) {
      errors[f.id] = `${f.name} maksimal ${TEXT_MAX} karakter.`;
    } else {
      values[f.id] = input;
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, values };
}

/**
 * The attributes to save: the checked values, plus stored values of fields that are
 * inactive now (so they come back if the field is turned on again).
 */
export function mergeAttributes(
  stored: unknown,
  inactiveIds: ReadonlySet<string>,
  values: Attributes,
): Attributes {
  const kept: Attributes = {};
  for (const [id, v] of Object.entries(asAttributes(stored))) {
    if (inactiveIds.has(id)) kept[id] = v;
  }
  return { ...kept, ...values };
}

/** Reads the JSON column safely: only string and number values. */
export function asAttributes(value: unknown): Attributes {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Attributes = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "string" || (typeof v === "number" && Number.isFinite(v))) out[k] = v;
  }
  return out;
}

/** A value for display: numbers in Indonesian format with the field's suffix. */
export function formatAttribute(field: Pick<FieldDef, "type" | "suffix">, value: AttributeValue) {
  if (field.type === "number" && typeof value === "number") {
    const n = formatNumber(value, { maxFractionDigits: 3 });
    return field.suffix ? `${n} ${field.suffix}` : n;
  }
  return String(value);
}

/** Form value of an attribute ("" when unset); numbers use a decimal comma. */
export function attributeInput(value: AttributeValue | undefined): string {
  if (value === undefined) return "";
  return typeof value === "number" ? String(value).replace(".", ",") : value;
}

/** "Merah, Biru,, merah " → ["Merah", "Biru"]: trimmed, no blanks, no duplicates. */
export function parseOptions(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\n,]/)) {
    const v = part.trim();
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out;
}
