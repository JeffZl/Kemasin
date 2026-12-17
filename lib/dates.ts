/** Today's date in Jakarta as YYYY-MM-DD. */
export function jakartaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** A YYYY-MM-DD string as the value Prisma expects for a DATE column (UTC midnight). */
export function toDateColumn(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/** A DATE column value back to YYYY-MM-DD. */
export function fromDateColumn(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}
