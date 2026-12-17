"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { ShellData } from "@/lib/shell";
import { Navbar } from "./navbar";
import { Sidebar } from "./sidebar";

type AppShellProps = {
  /** Resolved behind Suspense by the menu and user menu, so the page doesn't wait for it. */
  shell: Promise<ShellData | null>;
  children: ReactNode;
};

export function AppShell({ shell, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh">
      <Sidebar shell={shell} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex min-h-dvh flex-col transition-[padding] duration-200 lg:pl-sidebar lg:collapsed:pl-sidebar-collapsed">
        <Navbar shell={shell} onOpenMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
