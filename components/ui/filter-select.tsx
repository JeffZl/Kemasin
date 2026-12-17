"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/utils";

/** A <select> bound to one URL query param; empty value removes it. */
export function FilterSelect({
  name,
  label,
  options,
  allLabel = "Semua",
  className,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  allLabel?: string;
  className?: string;
}) {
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
    <select
      aria-label={label}
      value={searchParams.get(name) ?? ""}
      onChange={(e) => onChange(e.target.value)}
      className={cn("form-input w-auto pr-8", className)}
    >
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
