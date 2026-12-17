import type { StockMovementType, StockReferenceType } from "@/generated/prisma/enums";

export const MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  in: "Masuk",
  out: "Keluar",
  adjustment: "Penyesuaian",
  transfer_in: "Transfer masuk",
  transfer_out: "Transfer keluar",
};

export const REFERENCE_TYPE_LABELS: Record<StockReferenceType, string> = {
  sales_order: "Penjualan",
  goods_receipt: "Penerimaan barang",
  customer_return: "Retur customer",
  supplier_return: "Retur supplier",
  adjustment: "Penyesuaian stok",
  transfer: "Transfer gudang",
};
