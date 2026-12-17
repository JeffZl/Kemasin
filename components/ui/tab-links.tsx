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
    <nav aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          href={tab.href}
          scroll={false}
          aria-current={tab.value === active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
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
