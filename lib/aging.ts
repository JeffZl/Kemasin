/** Receivable aging buckets, by days past the due date (in WIB). */
export const AGING_BUCKETS = ["current", "1-30", "31-60", "61-90", "90+"] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

export const AGING_LABELS: Record<AgingBucket, string> = {
  current: "Belum jatuh tempo",
  "1-30": "1–30 hari",
  "31-60": "31–60 hari",
  "61-90": "61–90 hari",
  "90+": "> 90 hari",
};

export const AGING_BADGES: Record<AgingBucket, string> = {
  current: "badge-success",
  "1-30": "badge-info",
  "31-60": "badge-warning",
  "61-90": "badge-danger",
  "90+": "badge-danger",
};

const DAY_MS = 86_400_000;

/** The calendar date in Jakarta as a UTC-midnight timestamp, for whole-day arithmetic. */
function jakartaDay(date: Date): number {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .split("-")
    .map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Days past due; 0 or negative means not yet due. `dueDate` is a DATE column, which
 * Prisma returns as UTC midnight of that day.
 */
export function daysOverdue(dueDate: Date, today: Date): number {
  const due = Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate());
  return Math.round((jakartaDay(today) - due) / DAY_MS);
}

export function agingBucket(dueDate: Date, today: Date): AgingBucket {
  const days = daysOverdue(dueDate, today);
  if (days <= 0) return "current";
  if (days <= 30) return "1-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}
