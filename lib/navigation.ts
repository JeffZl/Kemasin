import {
  CalendarClock,
  ChartColumn,
  Factory,
  FileText,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Trophy,
  Truck,
  Undo2,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { Module } from "./permissions";

export type NavItem = {
  module: Module;
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Utama",
    items: [
      {
        module: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Ringkasan penjualan, piutang, pembelian, dan stok.",
      },
    ],
  },
  {
    label: "Master Data",
    items: [
      {
        module: "produk",
        label: "Produk",
        href: "/produk",
        icon: Package,
        description: "Daftar produk plastik, harga, dan margin.",
      },
      {
        module: "customer",
        label: "Customer",
        href: "/customer",
        icon: Users,
        description: "Data toko dan customer per segmen.",
      },
      {
        module: "supplier",
        label: "Supplier",
        href: "/supplier",
        icon: Factory,
        description: "Data supplier dan pabrik beserta riwayat PO.",
      },
      {
        module: "stok",
        label: "Stok",
        href: "/stok",
        icon: Warehouse,
        description: "Stok multi-gudang, pergerakan, dan penyesuaian.",
      },
    ],
  },
  {
    label: "Transaksi",
    items: [
      {
        module: "preorder",
        label: "Preorder",
        href: "/preorder",
        icon: CalendarClock,
        description: "Preorder customer, DP, ETA, dan alokasi.",
      },
      {
        module: "penjualan",
        label: "Penjualan",
        href: "/penjualan",
        icon: ShoppingCart,
        description: "Sales order dan status pengiriman.",
      },
      {
        module: "pembelian",
        label: "Pembelian",
        href: "/pembelian",
        icon: ShoppingBag,
        description: "Purchase order dan penerimaan barang.",
      },
      {
        module: "pengiriman",
        label: "Pengiriman",
        href: "/pengiriman",
        icon: Truck,
        description: "Surat jalan, driver, kendaraan, dan ETA.",
      },
      {
        module: "retur",
        label: "Retur",
        href: "/retur",
        icon: Undo2,
        description: "Retur dari customer dan ke supplier.",
      },
    ],
  },
  {
    label: "Keuangan",
    items: [
      {
        module: "invoice",
        label: "Invoice",
        href: "/invoice",
        icon: FileText,
        description: "Daftar invoice dan riwayat pembayaran.",
      },
      {
        module: "pembayaran",
        label: "Pembayaran",
        href: "/pembayaran",
        icon: Wallet,
        description: "Catat pembayaran dan bukti transfer.",
      },
      {
        module: "piutang",
        label: "Piutang",
        href: "/piutang",
        icon: Receipt,
        description: "Aging piutang per customer.",
      },
    ],
  },
  {
    label: "Analitik",
    items: [
      {
        module: "laporan",
        label: "Laporan",
        href: "/laporan",
        icon: ChartColumn,
        description: "Tren penjualan, pembelian, dan produk terlaris.",
      },
      {
        module: "sales_team",
        label: "Sales Team",
        href: "/sales-team",
        icon: Trophy,
        description: "Target, performa, dan ranking sales.",
      },
    ],
  },
  {
    label: "Sistem",
    items: [
      {
        module: "pengaturan",
        label: "Pengaturan",
        href: "/pengaturan",
        icon: Settings,
        description: "Perusahaan, pajak, notifikasi, akun, dan staff.",
      },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function getNavItem(module: Module): NavItem {
  const item = NAV_ITEMS.find((i) => i.module === module);
  if (!item) throw new Error(`No navigation item for module "${module}"`);
  return item;
}

/** Groups containing only the modules the user may view; empty groups are dropped. */
export function filterNavGroups(allowed: readonly Module[]): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => allowed.includes(i.module)),
  })).filter((g) => g.items.length > 0);
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
