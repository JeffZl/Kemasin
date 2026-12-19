"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { safeHref } from "@/lib/notification-rules";

const idSchema = z.uuid();

/** Marks the notification read and opens its page. Only the owner's own notifications. */
export async function openNotificationAction(formData: FormData) {
  const user = await requireUser();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) redirect("/notifikasi");
  const row = await db.notification.findFirst({
    where: { id: id.data, userId: user.id },
    select: { href: true, readAt: true },
  });
  if (!row) redirect("/notifikasi");
  if (!row.readAt) {
    await db.notification.update({ where: { id: id.data }, data: { readAt: new Date() } });
  }
  redirect(safeHref(row.href));
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser();
  await db.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/notifikasi");
}
