"use client";

import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { markAllNotificationsReadAction } from "@/app/actions/notifications";
import {
  NotificationItem,
  type NotificationRow,
} from "@/components/notifications/notification-item";

type Summary = { unread: number; items: NotificationRow[] };

const POLL_MS = 60_000;

async function fetchSummary(): Promise<Summary | null> {
  try {
    const res = await fetch("/notifikasi/ringkas", { cache: "no-store" });
    return res.ok ? ((await res.json()) as Summary) : null;
  } catch {
    // Offline or a deploy in progress: keep the last count.
    return null;
  }
}

/**
 * Navbar bell with the unread count. Refreshes on every page change, when the window
 * gets focus, and every minute while the tab is visible.
 */
export function NotificationBell() {
  const [data, setData] = useState<Summary | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Bumped to fetch again (poll, focus, after "mark all read").
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetchSummary().then((summary) => {
      if (!cancelled && summary) setData(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, version]);

  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && refresh();
    const timer = setInterval(tick, POLL_MS);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unread = data?.unread ?? 0;
  const label = unread > 0 ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) refresh();
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        data-testid="notification-bell"
        className="btn btn-ghost btn-sm relative px-2"
      >
        <Bell className="size-5!" aria-hidden />
        {unread > 0 ? (
          <span
            data-testid="notification-count"
            className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] leading-none font-semibold text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifikasi"
          className="fixed inset-x-3 top-16 z-30 rounded-xl border border-border bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Notifikasi</p>
            {unread > 0 ? (
              <form
                action={async () => {
                  await markAllNotificationsReadAction();
                  refresh();
                }}
              >
                <button type="submit" className="btn btn-ghost btn-sm text-xs">
                  <CheckCheck aria-hidden />
                  Tandai semua dibaca
                </button>
              </form>
            ) : null}
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-1.5">
            {!data ? (
              <p className="px-3 py-6 text-center text-sm text-muted">Memuat…</p>
            ) : data.items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted">Belum ada notifikasi.</p>
            ) : (
              data.items.map((item) => (
                <NotificationItem key={item.id} item={item} compact onOpen={() => setOpen(false)} />
              ))
            )}
          </div>
          <Link
            href="/notifikasi"
            onClick={() => setOpen(false)}
            className="block border-t border-border px-4 py-2.5 text-center text-sm font-medium text-primary-text hover:bg-surface-hover"
          >
            Lihat semua
          </Link>
        </div>
      ) : null}
    </div>
  );
}
