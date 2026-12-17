"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use } from "react";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { filterNavGroups, isActivePath, type NavGroup } from "@/lib/navigation";
import type { ShellData } from "@/lib/shell";
import { toggleSidebarCollapsed } from "@/lib/sidebar-state";
import { cn } from "@/lib/utils";

type SidebarProps = {
  shell: Promise<ShellData | null>;
  open: boolean;
  onClose: () => void;
};

export function Sidebar({ shell, open, onClose }: SidebarProps) {
  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-slate-900/40 transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        id="sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-sidebar transition-[translate,width] duration-200",
          "lg:w-sidebar lg:translate-x-0 lg:collapsed:w-sidebar-collapsed",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4 lg:collapsed:justify-center lg:collapsed:px-0">
          <Link href="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-sm font-bold text-white">
              S
            </span>
            <span className="flex flex-col leading-tight lg:collapsed:hidden">
              <span className="text-sm font-semibold text-foreground">SJP</span>
              <span className="text-xs text-muted">Distributor Plastik</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm px-2 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="size-5!" />
          </button>
        </div>

        <nav
          aria-label="Menu utama"
          className="flex-1 overflow-y-auto px-3 pb-4 lg:collapsed:overflow-visible lg:collapsed:px-2.5"
        >
          {/* The menu depends on the user's permissions, which stream in after the shell. */}
          <Suspense fallback={<NavSkeleton />}>
            <ShellNav shell={shell} onNavigate={onClose} />
          </Suspense>
        </nav>

        <div className="hidden shrink-0 border-t border-border p-3 lg:block lg:collapsed:px-2.5">
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className="sidebar-link group/link w-full lg:collapsed:justify-center lg:collapsed:px-0"
          >
            <PanelLeftClose aria-hidden className="lg:collapsed:hidden" />
            <PanelLeftOpen aria-hidden className="hidden lg:collapsed:block" />
            <span className="lg:collapsed:hidden">Ciutkan menu</span>
            <span className="hidden lg:collapsed:sr-only lg:collapsed:block">Perluas menu</span>
            <Tooltip>Perluas menu</Tooltip>
          </button>
        </div>
      </aside>
    </>
  );
}

function ShellNav({
  shell,
  onNavigate,
}: {
  shell: Promise<ShellData | null>;
  onNavigate: () => void;
}) {
  const data = use(shell);
  const groups = filterNavGroups(data?.allowedModules ?? []);
  return (
    // usePathname needs its own Suspense boundary under cacheComponents on dynamic routes.
    <Suspense fallback={<NavList groups={groups} pathname={null} onNavigate={onNavigate} />}>
      <ActiveNavList groups={groups} onNavigate={onNavigate} />
    </Suspense>
  );
}

function NavSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-1.5 pt-1">
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex h-8 items-center gap-2.5 px-2.5">
          <span className="size-[17px] shrink-0 animate-pulse rounded bg-surface-hover" />
          <span className="h-3 w-24 animate-pulse rounded bg-surface-hover lg:collapsed:hidden" />
        </div>
      ))}
    </div>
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
    <div className="flex flex-col">
      {groups.map((group, index) => (
        <div key={group.label}>
          {index > 0 ? (
            <>
              <p className="px-2.5 pt-4 pb-1 text-xs font-medium text-sidebar-muted lg:collapsed:hidden">
                {group.label}
              </p>
              <div
                aria-hidden
                className="mx-1.5 my-2.5 hidden border-t border-border lg:collapsed:block"
              />
            </>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = pathname !== null && isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.module}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      "sidebar-link group/link lg:collapsed:justify-center lg:collapsed:px-0",
                      active && "active",
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon aria-hidden />
                    <span className="truncate lg:collapsed:sr-only">{item.label}</span>
                    <Tooltip>{item.label}</Tooltip>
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

/** Label shown beside an icon when the desktop sidebar is collapsed. Visual only. */
function Tooltip({ children }: { children: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 rounded-md bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background lg:collapsed:group-hover/link:block lg:collapsed:group-focus-visible/link:block"
    >
      {children}
    </span>
  );
}
