import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { addDays, jakartaToday, toDateColumn } from "@/lib/dates";
import {
  NOTIFICATION_RULES,
  type NotificationKind,
  crossedBelowMinimum,
  pickRecipients,
} from "@/lib/notification-rules";
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import type { Role } from "@/lib/permissions";
import { UNIT_LABELS } from "@/lib/product";
import { getNotificationSettings } from "@/lib/settings";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";

/**
 * Creates in-app notifications. Each event helper runs inside the transaction of the
 * event itself, so a notification exists only if the event was saved.
 */

type Tx = Prisma.TransactionClient;

type Message = {
  title: string;
  body?: string | null;
  href: string;
  /** Sent at most once per user with the same key. */
  dedupeKey?: string;
};

/** Who may receive notifications of this kind: active users whose role may open the page. */
async function audience(tx: Tx, kind: NotificationKind, people: (string | null | undefined)[]) {
  const rule = NOTIFICATION_RULES[kind];
  const ids = people.filter((p): p is string => Boolean(p));
  const profiles = await tx.profile.findMany({
    where: { isActive: true, OR: [{ role: { in: [...rule.roles] } }, { id: { in: ids } }] },
    select: { id: true, role: true },
  });
  const permissions = await tx.rolePermission.findMany({
    where: { module: rule.module, action: "view" },
    select: { role: true },
  });
  return { profiles, allowedRoles: new Set<Role>(permissions.map((p) => p.role)) };
}

export async function notify(
  tx: Tx,
  kind: NotificationKind,
  message: Message,
  options: { people?: (string | null | undefined)[]; actorId?: string | null } = {},
) {
  const people = options.people ?? [];
  if (NOTIFICATION_RULES[kind].roles.length === 0 && !people.some(Boolean)) return 0;
  const { profiles, allowedRoles } = await audience(tx, kind, people);
  const userIds = pickRecipients(profiles, kind, {
    people,
    allowedRoles,
    actorId: options.actorId,
  });
  if (userIds.length === 0) return 0;
  const { count } = await tx.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      kind,
      title: message.title,
      body: message.body ?? null,
      href: message.href,
      dedupeKey: message.dedupeKey ?? null,
    })),
    skipDuplicates: true,
  });
  return count;
}

// --- Events -------------------------------------------------------------------

export async function notifySalesOrderConfirmed(tx: Tx, salesOrderId: string, actorId: string) {
  const so = await tx.salesOrder.findUniqueOrThrow({
    where: { id: salesOrderId },
    select: {
      number: true,
      customer: { select: { name: true } },
      warehouse: { select: { name: true } },
    },
  });
  await notify(
    tx,
    "so_confirmed",
    {
      title: `SO ${so.number} siap dikirim`,
      body: `${so.customer.name} · dari ${so.warehouse.name}`,
      href: `/pengiriman/baru?so=${salesOrderId}`,
    },
    { actorId },
  );
}

export async function notifyDeliveryAssigned(tx: Tx, deliveryId: string, actorId: string) {
  const d = await tx.delivery.findUniqueOrThrow({
    where: { id: deliveryId },
    select: {
      number: true,
      driverId: true,
      scheduledDate: true,
      salesOrder: { select: { customer: { select: { name: true, city: true } } } },
    },
  });
  if (!d.driverId) return;
  const { name, city } = d.salesOrder.customer;
  await notify(
    tx,
    "delivery_assigned",
    {
      title: `Tugas kirim ${d.number}`,
      body: `${name}${city ? `, ${city}` : ""} · jadwal ${formatDate(d.scheduledDate)}`,
      href: `/pengiriman/${deliveryId}`,
    },
    { people: [d.driverId], actorId },
  );
}

export async function notifyDeliveryOutcome(
  tx: Tx,
  deliveryId: string,
  outcome: "delivered" | "failed",
  actorId: string,
  detail: string | null,
) {
  const d = await tx.delivery.findUniqueOrThrow({
    where: { id: deliveryId },
    select: {
      number: true,
      salesOrder: {
        select: { id: true, number: true, salesId: true, customer: { select: { name: true } } },
      },
    },
  });
  const so = d.salesOrder;
  if (outcome === "delivered") {
    await notify(
      tx,
      "delivery_delivered",
      {
        title: `${so.number} sudah diterima customer`,
        body: `${so.customer.name}${detail ? ` · diterima oleh ${detail}` : ""} · ${d.number}`,
        href: `/penjualan/${so.id}`,
      },
      { people: [so.salesId], actorId },
    );
  } else {
    await notify(
      tx,
      "delivery_failed",
      {
        title: `Pengiriman ${d.number} gagal`,
        body: `${so.customer.name}${detail ? ` · ${detail}` : ""}`,
        href: `/pengiriman/${deliveryId}`,
      },
      { people: [so.salesId], actorId },
    );
  }
}

export async function notifyInvoiceCreated(tx: Tx, invoiceId: string, actorId: string) {
  const inv = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    select: { number: true, total: true, dueDate: true, customer: { select: { name: true } } },
  });
  await notify(
    tx,
    "invoice_created",
    {
      title: `Invoice ${inv.number} dibuat`,
      body: `${inv.customer.name} · ${formatCurrency(inv.total)} · jatuh tempo ${formatDate(inv.dueDate)}`,
      href: `/invoice/${invoiceId}`,
    },
    { actorId },
  );
}

export async function notifyGoodsReceived(
  tx: Tx,
  purchaseOrderId: string,
  receipt: { number: string; fullyReceived: boolean },
  actorId: string,
) {
  const po = await tx.purchaseOrder.findUniqueOrThrow({
    where: { id: purchaseOrderId },
    select: {
      number: true,
      supplier: { select: { name: true } },
      warehouse: { select: { name: true } },
    },
  });
  await notify(
    tx,
    "goods_received",
    {
      title: `Barang ${po.number} diterima${receipt.fullyReceived ? "" : " sebagian"}`,
      body: `${po.supplier.name} · ${po.warehouse.name} · ${receipt.number}`,
      href: `/pembelian/${purchaseOrderId}`,
    },
    { actorId },
  );
}

export async function notifyPaymentReceived(tx: Tx, paymentId: string, actorId: string) {
  const p = await tx.payment.findUniqueOrThrow({
    where: { id: paymentId },
    select: {
      number: true,
      amount: true,
      method: true,
      customerId: true,
      customer: { select: { name: true, salesId: true } },
    },
  });
  await notify(
    tx,
    "payment_received",
    {
      title: `Pembayaran ${formatCurrency(p.amount)} diterima`,
      body: `${p.customer.name} · ${p.number} · ${PAYMENT_METHOD_LABELS[p.method]}`,
      href: `/customer/${p.customerId}?tab=piutang`,
    },
    { people: [p.customer.salesId], actorId },
  );
}

/**
 * After stock left a warehouse: one notification per product whose total stock (active
 * warehouses) just went below its minimum. Products already below it stay quiet.
 */
export async function notifyLowStock(
  tx: Tx,
  decreases: { productId: string; quantity: Prisma.Decimal }[],
  actorId: string,
) {
  if (decreases.length === 0) return;
  const settings = await getNotificationSettings(tx);
  if (!settings.lowStock) return;

  const taken = new Map<string, Prisma.Decimal>();
  for (const d of decreases) {
    const prev = taken.get(d.productId);
    taken.set(d.productId, prev ? prev.plus(d.quantity) : d.quantity);
  }
  const ids = [...taken.keys()];
  const products = await tx.product.findMany({
    where: { id: { in: ids }, minStock: { gt: 0 } },
    select: { id: true, name: true, unit: true, minStock: true },
  });
  if (products.length === 0) return;
  const totals = await tx.stock.groupBy({
    by: ["productId"],
    where: { productId: { in: products.map((p) => p.id) }, warehouse: { isActive: true } },
    _sum: { quantity: true },
  });
  const after = new Map(totals.map((t) => [t.productId, t._sum.quantity]));
  const qty = (v: { toString(): string }) => formatNumber(v.toString(), { maxFractionDigits: 3 });

  for (const p of products) {
    const now = after.get(p.id) ?? 0;
    const before = taken.get(p.id)!.plus(now.toString());
    if (!crossedBelowMinimum(before, now, p.minStock)) continue;
    await notify(
      tx,
      "low_stock",
      {
        title: `Stok ${p.name} di bawah minimum`,
        body: `Sisa ${qty(now)} ${UNIT_LABELS[p.unit]}, minimum ${qty(p.minStock)}`,
        href: `/produk/${p.id}?tab=stok`,
      },
      { actorId },
    );
  }
}

// --- Reminders ------------------------------------------------------------------

const SWEEP_EVERY_MS = 10 * 60_000;
let lastSweep = 0;

/**
 * Invoice reminders (due soon, overdue), each sent once per user and invoice, and
 * clean-up of old notifications. Runs when someone loads their notifications, at most
 * every 10 minutes per server instance; running it more often changes nothing.
 */
export async function sweepNotifications(today = jakartaToday(), force = false) {
  if (!force && Date.now() - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = Date.now();

  const settings = await getNotificationSettings();
  const todayCol = toDateColumn(today);
  const open = { status: { in: ["unpaid", "partial"] as ("unpaid" | "partial")[] } };
  const select = {
    id: true,
    number: true,
    total: true,
    paidAmount: true,
    dueDate: true,
    customer: { select: { name: true, salesId: true } },
  } as const;

  const [overdue, dueSoon] = await Promise.all([
    settings.overdueInvoices
      ? db.invoice.findMany({ where: { ...open, dueDate: { lt: todayCol } }, select })
      : [],
    settings.dueSoonDays > 0
      ? db.invoice.findMany({
          where: {
            ...open,
            dueDate: { gte: todayCol, lte: addDays(todayCol, settings.dueSoonDays) },
          },
          select,
        })
      : [],
  ]);

  const rows: Prisma.NotificationCreateManyInput[] = [];
  const batches = [
    { kind: "invoice_overdue" as const, invoices: overdue },
    { kind: "invoice_due_soon" as const, invoices: dueSoon },
  ];
  for (const { kind, invoices } of batches) {
    if (invoices.length === 0) continue;
    const { profiles, allowedRoles } = await audience(
      db,
      kind,
      invoices.map((i) => i.customer.salesId),
    );
    for (const inv of invoices) {
      const rest = formatCurrency(inv.total.minus(inv.paidAmount));
      const message =
        kind === "invoice_overdue"
          ? {
              title: `Invoice ${inv.number} lewat jatuh tempo`,
              body: `${inv.customer.name} · sisa ${rest} · jatuh tempo ${formatDate(inv.dueDate)}`,
            }
          : {
              title: `Invoice ${inv.number} jatuh tempo ${formatDate(inv.dueDate)}`,
              body: `${inv.customer.name} · sisa ${rest}`,
            };
      for (const userId of pickRecipients(profiles, kind, {
        people: [inv.customer.salesId],
        allowedRoles,
      })) {
        rows.push({
          userId,
          kind,
          ...message,
          href: `/invoice/${inv.id}`,
          dedupeKey: `${kind}:${inv.id}`,
        });
      }
    }
  }
  if (rows.length > 0) await db.notification.createMany({ data: rows, skipDuplicates: true });

  // Read ones are kept for 90 days, unread ones for 180.
  const now = Date.now();
  await db.notification.deleteMany({
    where: {
      OR: [
        { readAt: { not: null }, createdAt: { lt: new Date(now - 90 * 86_400_000) } },
        { createdAt: { lt: new Date(now - 180 * 86_400_000) } },
      ],
    },
  });
}

// --- Reading ------------------------------------------------------------------

export const NOTIFICATION_SELECT = {
  id: true,
  kind: true,
  title: true,
  body: true,
  href: true,
  readAt: true,
  createdAt: true,
} as const;

/** Unread count and the latest few, for the navbar bell. */
export async function getNotificationSummary(userId: string, take = 8) {
  const [unread, items] = await Promise.all([
    db.notification.count({ where: { userId, readAt: null } }),
    db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      select: NOTIFICATION_SELECT,
    }),
  ]);
  return { unread, items };
}
