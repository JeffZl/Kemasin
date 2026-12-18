"use client";

import { ChevronDown, KeyRound, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/actions/auth";
import { initials, type ShellData } from "@/lib/shell";

export function UserMenu({ shell }: { shell: Promise<ShellData | null> }) {
  const data = use(shell);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  if (!data) return null;
  const { user } = data;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="user-menu"
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-surface-hover"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft-strong text-xs font-semibold text-primary-text">
          {initials(user.fullName)}
        </span>
        <span className="hidden flex-col items-start leading-tight sm:flex">
          <span className="text-sm font-medium text-foreground">{user.fullName}</span>
          <span className="text-xs text-muted">{user.roleLabel}</span>
        </span>
        <ChevronDown className="size-4 text-subtle" aria-hidden />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
        >
          <div className="border-b border-border px-3 pt-2 pb-3">
            <p className="truncate text-sm font-medium text-foreground">{user.fullName}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <span className="badge badge-info mt-2">{user.roleLabel}</span>
          </div>
          <Link
            role="menuitem"
            href="/akun"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground hover:bg-surface-hover"
          >
            <UserRound className="size-4 text-subtle" aria-hidden />
            Akun saya
          </Link>
          <Link
            role="menuitem"
            href="/ganti-password"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground hover:bg-surface-hover"
          >
            <KeyRound className="size-4 text-subtle" aria-hidden />
            Ganti password
          </Link>
          <form action={logoutAction}>
            <button
              role="menuitem"
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-danger-text hover:bg-danger-soft"
            >
              <LogOut className="size-4" aria-hidden />
              Keluar
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
