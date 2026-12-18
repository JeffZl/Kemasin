import type { DeliveryStatus } from "@/generated/prisma/enums";

export const DELIVERY_STATUS: Record<DeliveryStatus, { label: string; badge: string }> = {
  pending: { label: "Menunggu berangkat", badge: "badge-secondary" },
  on_the_way: { label: "Dalam perjalanan", badge: "badge-warning" },
  delivered: { label: "Terkirim", badge: "badge-success" },
  failed: { label: "Gagal kirim", badge: "badge-danger" },
  cancelled: { label: "Dibatalkan", badge: "badge-secondary" },
};
