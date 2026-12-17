/** Helpers for list pages driven by URL query params (?q=…&page=…&filter=…). */

export const PAGE_SIZE = 20;

export type SearchParams = Record<string, string | string[] | undefined>;

export function param(params: SearchParams, key: string): string | undefined {
  const value = params[key];
  const v = Array.isArray(value) ? value[0] : value;
  return v?.trim() ? v.trim() : undefined;
}

export function pageParam(params: SearchParams): number {
  const n = Number(param(params, "page"));
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Only accept a value from a known list (enum filters). */
export function enumParam<T extends string>(
  params: SearchParams,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const v = param(params, key);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export function pagination(page: number, total: number, pageSize = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);
  return {
    page: current,
    pageCount,
    skip: (current - 1) * pageSize,
    take: pageSize,
    from: total === 0 ? 0 : (current - 1) * pageSize + 1,
    to: Math.min(current * pageSize, total),
    total,
  };
}

/** The current query string with some keys replaced (undefined removes the key). */
export function withParams(
  params: SearchParams,
  changes: Record<string, string | number | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    const value = Array.isArray(v) ? v[0] : v;
    if (value) sp.set(k, value);
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined || v === "") sp.delete(k);
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A YYYY-MM-DD param as the start of that day in WIB (`end: true` gives the start of the
 * next day, for an exclusive upper bound). Invalid dates are ignored.
 */
export function dateParam(
  params: SearchParams,
  key: string,
  { end = false }: { end?: boolean } = {},
): Date | undefined {
  const v = param(params, key);
  if (!v || !DATE_RE.test(v)) return undefined;
  const date = new Date(`${v}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  if (end) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}
