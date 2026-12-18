import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

const LOCALE = "id-ID";
const TIME_ZONE = "Asia/Jakarta";

/** Merge class names, resolving conflicting Tailwind utilities. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Any numeric value we format: plain numbers, numeric strings, bigint,
 * or a Decimal-like object (e.g. Prisma.Decimal) whose toString() is numeric.
 */
export type NumericLike = number | string | bigint | { toString(): string };

function toNumber(value: NumericLike | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "number" ? value : Number(String(value));
  return Number.isFinite(n) ? n : null;
}

type CurrencyOptions = {
  /** Digits after the decimal separator. Rupiah defaults to 0. */
  fractionDigits?: number;
  /** Shown when the value is null, undefined or not a number. */
  fallback?: string;
};

/** Format a value as Rupiah, e.g. `Rp 1.500.000`. */
export function formatCurrency(
  value: NumericLike | null | undefined,
  { fractionDigits = 0, fallback = "-" }: CurrencyOptions = {},
): string {
  const n = toNumber(value);
  if (n === null) return fallback;
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(n);
}

type NumberOptions = {
  /** Maximum digits after the decimal separator. Defaults to 2. */
  maxFractionDigits?: number;
  fallback?: string;
};

/** Format a quantity or plain number with Indonesian separators, e.g. `1.234,5`. */
export function formatNumber(
  value: NumericLike | null | undefined,
  { maxFractionDigits = 2, fallback = "-" }: NumberOptions = {},
): string {
  const n = toNumber(value);
  if (n === null) return fallback;
  return new Intl.NumberFormat(LOCALE, {
    maximumFractionDigits: maxFractionDigits,
  }).format(n);
}

type DateStyle = "short" | "medium" | "long" | "datetime";

const DATE_FORMATS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  // 17/12/2026
  short: { day: "2-digit", month: "2-digit", year: "numeric" },
  // 17 Des 2026
  medium: { day: "numeric", month: "short", year: "numeric" },
  // 17 Desember 2026
  long: { day: "numeric", month: "long", year: "numeric" },
  // 17 Des 2026, 14.30
  datetime: {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  },
};

/** Format a date in Indonesian, always in WIB (Asia/Jakarta). */
export function formatDate(
  value: Date | string | number | null | undefined,
  style: DateStyle = "medium",
  fallback = "-",
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(LOCALE, { ...DATE_FORMATS[style], timeZone: TIME_ZONE }).format(
    date,
  );
}

/** Short Rupiah for chart axes and tight spaces, e.g. `Rp 25 jt`, `Rp 1,2 M`. */
export function formatCompactCurrency(value: NumericLike | null | undefined, fallback = "-") {
  const n = toNumber(value);
  if (n === null) return fallback;
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency: "IDR",
    notation: "compact",
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(n);
}
