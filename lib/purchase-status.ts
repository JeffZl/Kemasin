import type { PurchaseOrderStatus } from "@/generated/prisma/enums";

export const PURCHASE_ORDER_STATUS: Record<PurchaseOrderStatus, { label: string; badge: string }> =
  {
    draft: { label: "Draft", badge: "badge-secondary" },
    ordered: { label: "Dipesan", badge: "badge-info" },
    partially_received: { label: "Diterima sebagian", badge: "badge-warning" },
    received: { label: "Diterima", badge: "badge-success" },
    completed: { label: "Selesai", badge: "badge-success" },
    cancelled: { label: "Dibatalkan", badge: "badge-danger" },
  };

/** POs still waiting for goods. */
export const OPEN_PO_STATUSES = [
  "ordered",
  "partially_received",
] as const satisfies readonly PurchaseOrderStatus[];
