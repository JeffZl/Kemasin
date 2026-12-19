"use client";

import { Menu } from "lucide-react";
import { Suspense } from "react";
import type { ShellData } from "@/lib/shell";
import { InstallButton } from "./install-button";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

type NavbarProps = {
  shell: Promise<ShellData | null>;
  onOpenMenu: () => void;
};

export function Navbar({ shell, onOpenMenu }: NavbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        className="btn btn-ghost btn-sm -ml-2 px-2 lg:hidden"
        aria-label="Buka menu"
        aria-controls="sidebar"
      >
        <Menu className="size-5!" />
      </button>

      <span className="text-sm font-semibold text-foreground lg:hidden">Kemasin</span>

      <div className="ml-auto flex items-center gap-3">
        <InstallButton />
        <ThemeToggle />
        {/* Reads the URL to refresh on navigation, so it streams in after the static shell. */}
        <Suspense fallback={<span className="size-9" aria-hidden />}>
          <NotificationBell />
        </Suspense>
        <Suspense
          fallback={<span className="size-8 animate-pulse rounded-full bg-surface-hover" />}
        >
          <UserMenu shell={shell} />
        </Suspense>
      </div>
    </header>
  );
}
