import type { PreOrderStatus } from "@/generated/prisma/enums";

export const PRE_ORDER_STATUS: Record<PreOrderStatus, { label: string; badge: string }> = {
  draft: { label: "Draft", badge: "badge-secondary" },
  confirmed: { label: "Dikonfirmasi", badge: "badge-info" },
  allocated: { label: "Stok teralokasi", badge: "badge-warning" },
  converted: { label: "Jadi SO", badge: "badge-success" },
  cancelled: { label: "Dibatalkan", badge: "badge-danger" },
};
