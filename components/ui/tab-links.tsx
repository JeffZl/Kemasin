import Link from "next/link";
import { cn } from "@/lib/utils";

/** Tabs driven by a URL param, so each tab is linkable and rendered on the server. */
export function TabLinks({
  tabs,
  active,
  label,
}: {
  tabs: { href: string; label: string; value: string }[];
  active: string;
  label: string;
}) {
  return (
    // The baseline is an inset shadow, not a border, so the active underline can sit on it
    // without overflowing. Many tabs still scroll sideways on narrow screens, without a
    // visible scrollbar.
    <nav
      aria-label={label}
      className="mb-6 scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--border)]"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          href={tab.href}
          scroll={false}
          aria-current={tab.value === active ? "page" : undefined}
          className={cn(
            "border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
            tab.value === active
              ? "border-primary-600 text-primary-text"
              : "border-transparent text-muted hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
