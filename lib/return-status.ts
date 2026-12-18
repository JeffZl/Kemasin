import type { ReturnStatus, ReturnType } from "@/generated/prisma/enums";

export const RETURN_STATUS: Record<ReturnStatus, { label: string; badge: string }> = {
  draft: { label: "Menunggu proses", badge: "badge-secondary" },
  approved: { label: "Disetujui", badge: "badge-info" },
  completed: { label: "Selesai", badge: "badge-success" },
  rejected: { label: "Ditolak", badge: "badge-danger" },
};

export const RETURN_TYPE_LABELS: Record<ReturnType, string> = {
  customer: "Retur customer",
  supplier: "Retur ke supplier",
};
