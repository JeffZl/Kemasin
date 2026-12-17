import type { CustomerSegment } from "@/generated/prisma/enums";

export const SEGMENTS = [
  "retail",
  "grosir",
  "industri",
  "horeka",
  "lainnya",
] as const satisfies readonly CustomerSegment[];

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  retail: "Retail",
  grosir: "Grosir",
  industri: "Industri",
  horeka: "Horeka",
  lainnya: "Lainnya",
};

export const SEGMENT_BADGES: Record<CustomerSegment, string> = {
  retail: "badge-info",
  grosir: "badge-success",
  industri: "badge-warning",
  horeka: "badge-danger",
  lainnya: "badge-secondary",
};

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
