import Decimal from "decimal.js";
import { z } from "zod";

/** Optional free text: trimmed, empty becomes null. */
export function optionalText(max: number, label: string) {
  return z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .transform((v) => v || null);
}

type DecimalOptions = {
  label: string;
  /** Digits after the decimal point allowed. */
  scale: number;
  min?: number;
  max?: number;
  /** Must be greater than `min`, not equal. */
  exclusiveMin?: boolean;
};

const DECIMAL_RE = /^\d+(\.\d+)?$/;

/**
 * A non-negative decimal from a form field ("1500", "1500.5"), kept as a string so no
 * precision is lost before it reaches Prisma's Decimal.
 */
export function decimalString({
  label,
  scale,
  min = 0,
  max = 1e13,
  exclusiveMin = false,
}: DecimalOptions) {
  return z
    .string({ error: `Isi ${label.toLowerCase()}.` })
    .trim()
    .min(1, `Isi ${label.toLowerCase()}.`)
    .superRefine((value, ctx) => {
      if (!DECIMAL_RE.test(value)) {
        ctx.addIssue({ code: "custom", message: `${label} harus berupa angka.` });
        return;
      }
      const d = new Decimal(value);
      if (d.decimalPlaces() > scale) {
        ctx.addIssue({
          code: "custom",
          message:
            scale === 0
              ? `${label} harus bilangan bulat.`
              : `${label} maksimal ${scale} angka di belakang koma.`,
        });
      } else if (exclusiveMin ? d.lte(min) : d.lt(min)) {
        ctx.addIssue({ code: "custom", message: `${label} harus lebih dari ${min}.` });
      } else if (d.gt(max)) {
        ctx.addIssue({ code: "custom", message: `${label} terlalu besar.` });
      }
    })
    .transform((v) => new Decimal(v).toFixed());
}

/** Like decimalString, but an empty field becomes null. */
export function optionalDecimalString(options: DecimalOptions) {
  const inner = decimalString(options);
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (!value) return null;
      const result = inner.safeParse(value);
      if (result.success) return result.data;
      for (const issue of result.error.issues)
        ctx.addIssue({ code: "custom", message: issue.message });
      return z.NEVER;
    });
}

/** A form field holding JSON (e.g. line items), parsed and then checked by `schema`. */
export function jsonField<T extends z.ZodType>(schema: T, message = "Data tidak valid.") {
  return z
    .string()
    .transform((value, ctx) => {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
    })
    .pipe(schema);
}
