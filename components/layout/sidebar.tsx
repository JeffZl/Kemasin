"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { X } from "lucide-react";
import { filterNavGroups, isActivePath, type NavGroup } from "@/lib/navigation";
import type { Module } from "@/lib/permissions";
import { cn } from "@/lib/utils";

type SidebarProps = {
  allowedModules: Module[];
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ allowedModules, open, onClose }: SidebarProps) {
  const groups = filterNavGroups(allowedModules);

  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-slate-900/50 transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        id="sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary-600 text-sm font-bold text-white">
              S
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-sm font-semibold text-white">SJP</span>
              <span className="text-xs text-sidebar-muted">Distributor Plastik</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-sidebar-text hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav aria-label="Menu utama" className="flex-1 overflow-y-auto px-3 pb-6">
          {/* usePathname needs a Suspense boundary under cacheComponents on dynamic routes. */}
          <Suspense fallback={<NavList groups={groups} pathname={null} onNavigate={onClose} />}>
            <ActiveNavList groups={groups} onNavigate={onClose} />
          </Suspense>
        </nav>
      </aside>
    </>
  );
}

function ActiveNavList(props: { groups: NavGroup[]; onNavigate: () => void }) {
  const pathname = usePathname();
  return <NavList {...props} pathname={pathname} />;
}

function NavList({
  groups,
  pathname,
  onNavigate,
}: {
  groups: NavGroup[];
  pathname: string | null;
  onNavigate: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = pathname !== null && isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.module}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn("sidebar-link", active && "active")}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
