/** Badge colours a segment can have (design-system badge variants). */
export const SEGMENT_COLORS = ["info", "success", "warning", "danger", "secondary"] as const;
export type SegmentColor = (typeof SEGMENT_COLORS)[number];

export const SEGMENT_COLOR_LABELS: Record<SegmentColor, string> = {
  info: "Biru",
  success: "Hijau",
  warning: "Kuning",
  danger: "Merah",
  secondary: "Abu-abu",
};

/** The badge class for a segment colour; unknown values fall back to grey. */
export function segmentBadge(color: string): string {
  return `badge-${(SEGMENT_COLORS as readonly string[]).includes(color) ? color : "secondary"}`;
}

/**
 * NPWP for display. 15 digits use the classic 99.999.999.9-999.999 layout; the 16-digit
 * NPWP (NIK-based, since 2024) is shown in groups of four.
 */
export function formatNpwp(npwp: string | null | undefined): string {
  if (!npwp) return "-";
  const d = npwp.replace(/\D/g, "");
  if (d.length === 15) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}.${d.slice(8, 9)}-${d.slice(9, 12)}.${d.slice(12)}`;
  }
  if (d.length === 16) return d.replace(/(\d{4})(?=\d)/g, "$1 ");
  return npwp;
}
