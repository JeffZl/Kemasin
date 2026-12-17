import type { InvoiceStatus, SalesOrderStatus } from "@/generated/prisma/enums";

export const SALES_ORDER_STATUS: Record<SalesOrderStatus, { label: string; badge: string }> = {
  draft: { label: "Draft", badge: "badge-secondary" },
  confirmed: { label: "Dikonfirmasi", badge: "badge-info" },
  shipping: { label: "Dikirim", badge: "badge-warning" },
  completed: { label: "Selesai", badge: "badge-success" },
  cancelled: { label: "Dibatalkan", badge: "badge-danger" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, { label: string; badge: string }> = {
  unpaid: { label: "Belum dibayar", badge: "badge-danger" },
  partial: { label: "Dibayar sebagian", badge: "badge-warning" },
  paid: { label: "Lunas", badge: "badge-success" },
  cancelled: { label: "Dibatalkan", badge: "badge-secondary" },
};
