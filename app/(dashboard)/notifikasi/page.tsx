import { Bell, CheckCheck } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { markAllNotificationsReadAction } from "@/app/actions/notifications";
import { NotificationItem } from "@/components/notifications/notification-item";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { TableSkeleton } from "@/components/ui/skeleton";
import { TabLinks } from "@/components/ui/tab-links";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { type SearchParams, enumParam, pageParam, pagination } from "@/lib/list-params";
import { NOTIFICATION_SELECT, sweepNotifications } from "@/lib/notifications";

export const metadata: Metadata = { title: "Notifikasi" };

export default function NotificationsPage({ searchParams }: PageProps<"/notifikasi">) {
  return (
    <>
      <PageHeader title="Notifikasi" subtitle="Kabar terbaru tentang pekerjaan Anda." />
      <Suspense fallback={<TableSkeleton />}>
        <NotificationList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function NotificationList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const params = await searchParams;
  const unreadOnly = enumParam(params, "status", ["belum"] as const) === "belum";

  await sweepNotifications();
  const where = { userId: user.id, ...(unreadOnly && { readAt: null }) };
  const [total, unread] = await Promise.all([
    db.notification.count({ where }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const page = pagination(pageParam(params), total);
  const items = await db.notification.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: page.skip,
    take: page.take,
    select: NOTIFICATION_SELECT,
  });

  return (
    <>
      <TabLinks
        label="Filter notifikasi"
        active={unreadOnly ? "belum" : "semua"}
        tabs={[
          { value: "semua", label: "Semua", href: "/notifikasi" },
          {
            value: "belum",
            label: unread > 0 ? `Belum dibaca (${unread})` : "Belum dibaca",
            href: "/notifikasi?status=belum",
          },
        ]}
      />
      <div className="card p-0">
        {unread > 0 ? (
          <div className="flex justify-end border-b border-border p-3">
            <form action={markAllNotificationsReadAction}>
              <button type="submit" className="btn btn-secondary btn-sm">
                <CheckCheck aria-hidden />
                Tandai semua dibaca
              </button>
            </form>
          </div>
        ) : null}
        {items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={unreadOnly ? "Semua sudah dibaca" : "Belum ada notifikasi"}
            description={
              unreadOnly ? undefined : "Notifikasi muncul saat ada pekerjaan yang menyangkut Anda."
            }
            className="border-0 shadow-none"
          />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id}>
                <NotificationItem item={item} />
              </li>
            ))}
          </ul>
        )}
        <Pagination basePath="/notifikasi" params={params} {...page} />
      </div>
    </>
  );
}
