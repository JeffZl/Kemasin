/**
 * Who receives which in-app notification. Pure, so it is unit tested and also shown on
 * Pengaturan › Notifikasi.
 */
import type { NotificationKind } from "@/generated/prisma/enums";
import { isLowStock } from "@/lib/product";
import type { Module, Role } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";

export type { NotificationKind };

type Rule = {
  label: string;
  /** Every active user with one of these roles. */
  roles: readonly Role[];
  /** A specific person, described for the settings page. */
  person?: string;
  /** The module of the page the notification opens: users who can't view it get none. */
  module: Module;
  /** The Pengaturan › Notifikasi switch that turns it off, if any. */
  setting?: "lowStock" | "overdueInvoices" | "dueSoonDays";
};

export const NOTIFICATION_RULES: Record<NotificationKind, Rule> = {
  so_confirmed: { label: "SO dikonfirmasi, siap dikirim", roles: ["gudang"], module: "pengiriman" },
  delivery_assigned: {
    label: "Surat jalan ditugaskan",
    roles: [],
    person: "driver yang ditugaskan",
    module: "pengiriman",
  },
  delivery_delivered: {
    label: "Pesanan diterima customer",
    roles: [],
    person: "sales SO",
    module: "penjualan",
  },
  delivery_failed: {
    label: "Pengiriman gagal",
    roles: ["gudang"],
    person: "sales SO",
    module: "pengiriman",
  },
  invoice_created: { label: "Invoice dibuat", roles: ["finance"], module: "invoice" },
  goods_received: { label: "Barang PO diterima", roles: ["purchasing"], module: "pembelian" },
  payment_received: {
    label: "Pembayaran diterima",
    roles: [],
    person: "sales customer",
    module: "customer",
  },
  low_stock: {
    label: "Stok turun di bawah minimum",
    roles: ["gudang", "purchasing"],
    module: "produk",
    setting: "lowStock",
  },
  invoice_due_soon: {
    label: "Invoice segera jatuh tempo",
    roles: ["finance"],
    person: "sales customer",
    module: "invoice",
    setting: "dueSoonDays",
  },
  invoice_overdue: {
    label: "Invoice lewat jatuh tempo",
    roles: ["finance"],
    person: "sales customer",
    module: "invoice",
    setting: "overdueInvoices",
  },
};

/**
 * The users to notify: everyone with one of the rule's roles plus the named people,
 * only if their role may open the linked page, never the person who caused the event.
 */
export function pickRecipients(
  profiles: readonly { id: string; role: Role }[],
  kind: NotificationKind,
  options: {
    people?: readonly (string | null | undefined)[];
    allowedRoles: ReadonlySet<Role>;
    actorId?: string | null;
  },
): string[] {
  const rule = NOTIFICATION_RULES[kind];
  const people = new Set(options.people?.filter((p): p is string => Boolean(p)));
  const ids = profiles
    .filter((p) => rule.roles.includes(p.role) || people.has(p.id))
    .filter((p) => options.allowedRoles.has(p.role) && p.id !== options.actorId)
    .map((p) => p.id);
  return [...new Set(ids)];
}

type Qty = { toString(): string } | number | string;

/** True when this change took the product from enough stock to below its minimum. */
export function crossedBelowMinimum(before: Qty, after: Qty, minStock: Qty): boolean {
  return (
    !isLowStock(before.toString(), minStock.toString()) &&
    isLowStock(after.toString(), minStock.toString())
  );
}

/** Only paths inside the app may be opened (no other sites). */
export function safeHref(href: string): string {
  return href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/\\")
    ? href
    : "/notifikasi";
}

/** "baru saja", "5 menit lalu", "3 jam lalu", "kemarin", then the date. */
export function timeAgo(date: Date, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  if (hours < 48) return "kemarin";
  return formatDate(date);
}
