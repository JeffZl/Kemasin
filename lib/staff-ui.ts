import { ROLE_LABELS, type Role } from "@/lib/permissions";

export const ROLE_BADGE: Record<Role, string> = {
  owner: "badge-info",
  admin: "badge-info",
  gudang: "badge-secondary",
  sales: "badge-success",
  finance: "badge-warning",
  purchasing: "badge-secondary",
  driver: "badge-secondary",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: "Akses penuh, termasuk mengelola owner lain.",
  admin: "Akses penuh kecuali akun owner dan penghapusan pengaturan.",
  gudang: "Stok, penerimaan barang, pengiriman, retur.",
  sales: "Customer, preorder, penjualan, piutang (lihat).",
  finance: "Invoice, pembayaran, piutang, laporan.",
  purchasing: "Supplier, pembelian, produk.",
  driver: "Pengiriman yang ditugaskan.",
};

export function roleOptions(roles: readonly Role[]) {
  return roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
}
