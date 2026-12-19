import { openNotificationAction } from "@/app/actions/notifications";
import { type NotificationKind, timeAgo } from "@/lib/notification-rules";
import { cn } from "@/lib/utils";
import { KindIcon } from "./kind-icon";

export type NotificationRow = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  readAt: Date | string | null;
  createdAt: Date | string;
};

/** One notification; clicking it marks it read and opens its page. */
export function NotificationItem({
  item,
  compact = false,
  onOpen,
}: {
  item: NotificationRow;
  compact?: boolean;
  onOpen?: () => void;
}) {
  const unread = !item.readAt;
  const created = new Date(item.createdAt);
  return (
    <form action={openNotificationAction} onSubmit={onOpen}>
      <input type="hidden" name="id" value={item.id} />
      <button
        type="submit"
        data-testid="notification-item"
        data-unread={unread || undefined}
        className={cn(
          "flex w-full items-start gap-3 text-left hover:bg-surface-hover",
          compact ? "rounded-lg px-3 py-2.5" : "px-4 py-3.5",
          unread && "bg-primary-soft/40",
        )}
      >
        <KindIcon kind={item.kind} />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block text-sm text-foreground",
              unread ? "font-semibold" : "font-medium",
              compact && "line-clamp-2",
            )}
          >
            {item.title}
          </span>
          {item.body ? (
            <span className={cn("mt-0.5 block text-xs text-muted", compact && "line-clamp-2")}>
              {item.body}
            </span>
          ) : null}
          <time
            dateTime={created.toISOString()}
            className="mt-1 block text-xs text-subtle"
            suppressHydrationWarning
          >
            {timeAgo(created)}
          </time>
        </span>
        {unread ? (
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-600">
            <span className="sr-only">Belum dibaca</span>
          </span>
        ) : null}
      </button>
    </form>
  );
}
