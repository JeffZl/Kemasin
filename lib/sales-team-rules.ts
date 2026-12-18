import Decimal from "decimal.js";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export type Month = { year: number; month: number };

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** "2026-12" from the URL, or the given fallback (normally this month in WIB). */
export function parseMonth(value: string | undefined, fallback: Month): Month {
  const m = value ? MONTH_RE.exec(value) : null;
  if (!m) return fallback;
  const year = Number(m[1]);
  return year >= 2000 && year <= 2100 ? { year, month: Number(m[2]) } : fallback;
}

export const monthParam = ({ year, month }: Month) => `${year}-${String(month).padStart(2, "0")}`;

export function shiftMonth({ year, month }: Month, by: number): Month {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function monthFromIsoDate(isoDate: string): Month {
  return { year: Number(isoDate.slice(0, 4)), month: Number(isoDate.slice(5, 7)) };
}

/** First day of the month and of the next, as DATE column values (UTC midnight). */
export function monthDates({ year, month }: Month) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

/** The same month as instants in WIB, for timestamp columns such as createdAt. */
export function monthInstants(m: Month) {
  const next = shiftMonth(m, 1);
  return {
    start: new Date(`${monthParam(m)}-01T00:00:00+07:00`),
    end: new Date(`${monthParam(next)}-01T00:00:00+07:00`),
  };
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
export const monthLabel = ({ year, month }: Month) => `${MONTH_NAMES[month - 1]} ${year}`;
export const monthShortLabel = ({ month }: Month) => MONTH_NAMES[month - 1].slice(0, 3);

/** Share of target reached, in percent with one decimal; null when there is no target. */
export function achievement(sales: Value, target: Value): number | null {
  const t = dec(target);
  if (t.lte(0)) return null;
  return dec(sales).div(t).mul(100).toDecimalPlaces(1).toNumber();
}

export type Ranked<T> = T & { rank: number; achievement: number | null };

/**
 * Ranks by share of target reached; people without a target come after, by sales.
 * Ties share a rank (1, 2, 2, 4).
 */
export function rankTeam<T extends { sales: Value; target: Value }>(rows: T[]): Ranked<T>[] {
  const scored = rows.map((r) => ({ ...r, achievement: achievement(r.sales, r.target) }));
  const key = (r: (typeof scored)[number]): [number, Decimal] => [
    r.achievement ?? -Infinity,
    dec(r.sales),
  ];
  scored.sort((a, b) => {
    const [pa, sa] = key(a);
    const [pb, sb] = key(b);
    if (pa !== pb) return pb - pa;
    return sb.comparedTo(sa);
  });
  let rank = 0;
  return scored.map((r, i) => {
    const prev = scored[i - 1];
    const same = prev && prev.achievement === r.achievement && dec(prev.sales).equals(dec(r.sales));
    if (!same) rank = i + 1;
    return { ...r, rank };
  });
}
