import { getSession } from "@/lib/auth";
import { getNotificationSummary, sweepNotifications } from "@/lib/notifications";

/** The navbar bell's data: unread count and the latest notifications, as JSON. */
export async function GET() {
  const session = await getSession();
  if (session.status !== "ok") {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  await sweepNotifications();
  const { unread, items } = await getNotificationSummary(session.user.id);
  return Response.json({ unread, items }, { headers: { "Cache-Control": "private, no-store" } });
}
