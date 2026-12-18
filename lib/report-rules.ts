import { type Month, monthParam, parseMonth, shiftMonth } from "@/lib/sales-team-rules";

export const MAX_REPORT_MONTHS = 24;

const index = (m: Month) => m.year * 12 + m.month - 1;
export const monthsBetween = (from: Month, to: Month) => index(to) - index(from) + 1;

/**
 * The report's months from the URL: `dari` and `sampai` as YYYY-MM. Defaults to the six
 * months ending this month; reversed bounds are swapped and long ranges cut to the last
 * 24 months.
 */
export function parsePeriod(from: string | undefined, to: string | undefined, current: Month) {
  let end = parseMonth(to, current);
  let start = parseMonth(from, shiftMonth(end, -5));
  if (index(start) > index(end)) [start, end] = [end, start];
  if (monthsBetween(start, end) > MAX_REPORT_MONTHS)
    start = shiftMonth(end, -(MAX_REPORT_MONTHS - 1));
  return { from: start, to: end };
}

export function listMonths(from: Month, to: Month): Month[] {
  return Array.from({ length: monthsBetween(from, to) }, (_, i) => shiftMonth(from, i));
}

/** Quick ranges ending this month, as URL params. */
export function presets(current: Month) {
  const range = (months: number) => ({
    dari: monthParam(shiftMonth(current, -(months - 1))),
    sampai: monthParam(current),
  });
  return [
    { label: "3 bulan", ...range(3) },
    { label: "6 bulan", ...range(6) },
    { label: "12 bulan", ...range(12) },
    {
      label: "Tahun ini",
      dari: monthParam({ year: current.year, month: 1 }),
      sampai: monthParam(current),
    },
  ];
}
