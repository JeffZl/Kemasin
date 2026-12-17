"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

/** A date input bound to one URL query param (YYYY-MM-DD). */
export function DateFilter({ name, label }: { name: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  function onChange(value: string) {
    const sp = new URLSearchParams(searchParams.toString());
    if (value) sp.set(name, value);
    else sp.delete(name);
    sp.delete("page");
    const qs = sp.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      {label}
      <input
        type="date"
        aria-label={`Tanggal ${label.toLowerCase()}`}
        value={searchParams.get(name) ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="form-input w-auto"
      />
    </label>
  );
}
