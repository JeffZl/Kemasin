import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A headline figure; the whole card links to the module when `href` is given. */
export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  href,
  tone = "default",
  testId,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon: LucideIcon;
  href: string;
  tone?: "default" | "warning" | "danger";
  testId?: string;
}) {
  return (
    <Link
      href={href}
      className="card-stat group flex items-start justify-between gap-3 transition-colors hover:border-border-strong"
      data-testid={testId}
    >
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-1 truncate text-xl font-semibold text-foreground tabular-nums">{value}</p>
        {note ? <div className="mt-0.5 text-xs text-muted">{note}</div> : null}
      </div>
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          tone === "danger" && "bg-danger-soft text-danger-text",
          tone === "warning" && "bg-warning-soft text-warning-text",
          tone === "default" && "bg-primary-soft text-primary-text",
        )}
        aria-hidden
      >
        <Icon className="size-4.5" />
      </span>
    </Link>
  );
}

/** A titled card with a short list and a "see all" link. */
export function ListCard({
  title,
  count,
  href,
  empty,
  children,
  testId,
}: {
  title: string;
  count?: number;
  href: string;
  empty: string;
  children: ReactNode[];
  testId?: string;
}) {
  return (
    <section className="card flex flex-col p-0" aria-label={title} data-testid={testId}>
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          {title}
          {count ? <span className="badge badge-secondary">{count}</span> : null}
        </h2>
        <Link href={href} className="text-xs font-medium text-primary-text hover:underline">
          Lihat semua
        </Link>
      </header>
      {children.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">{children}</ul>
      )}
    </section>
  );
}

export function ListRow({
  href,
  title,
  detail,
  aside,
  asideNote,
  testId,
}: {
  href: string;
  title: ReactNode;
  detail: ReactNode;
  aside: ReactNode;
  asideNote?: ReactNode;
  testId?: string;
}) {
  return (
    <li data-testid={testId}>
      <Link
        href={href}
        className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm hover:bg-surface-hover"
      >
        <span className="min-w-0">
          <span className="block truncate font-medium text-foreground">{title}</span>
          <span className="block truncate text-xs text-muted">{detail}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block whitespace-nowrap tabular-nums">{aside}</span>
          {asideNote ? <span className="block text-xs">{asideNote}</span> : null}
        </span>
      </Link>
    </li>
  );
}

/** One line of the "needs attention" card. */
export function AttentionItem({
  icon: Icon,
  tone,
  href,
  children,
}: {
  icon: LucideIcon;
  tone: "warning" | "danger" | "info";
  href: string;
  children: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm text-foreground hover:bg-surface-hover"
      >
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md",
            tone === "danger" && "bg-danger-soft text-danger-text",
            tone === "warning" && "bg-warning-soft text-warning-text",
            tone === "info" && "bg-info-soft text-info-text",
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <span>{children}</span>
      </Link>
    </li>
  );
}
