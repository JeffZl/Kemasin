/** "Selamat pagi/siang/sore/malam" for the hour in WIB. */
export function greeting(now: Date = new Date()) {
  const hour = (now.getUTCHours() + 7) % 24;
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 19) return "Selamat sore";
  return "Selamat malam";
}

/** Whole days from `date` to `today` (both YYYY-MM-DD); positive when `date` is past. */
export function daysLate(today: string, date: Date | string) {
  const d = typeof date === "string" ? date : date.toISOString().slice(0, 10);
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);
}
