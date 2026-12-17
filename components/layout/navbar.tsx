"use client";

import { Menu } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";

type NavbarProps = {
  roleLabel: string;
  onOpenMenu: () => void;
};

export function Navbar({ roleLabel, onOpenMenu }: NavbarProps) {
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

      <span className="text-sm font-semibold text-foreground lg:hidden">SJP</span>

      <div className="ml-auto flex items-center gap-3">
        <ThemeToggle />
        <span className="badge badge-info hidden sm:inline-flex">{roleLabel}</span>
        <span
          className="flex size-9 items-center justify-center rounded-full bg-primary-soft-strong text-sm font-semibold text-primary-text"
          aria-hidden
        >
          {roleLabel.charAt(0)}
        </span>
      </div>
    </header>
  );
}
