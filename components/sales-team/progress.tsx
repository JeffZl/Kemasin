import { cn } from "@/lib/utils";

/** Share of target as a bar plus the number, so it never depends on color alone. */
export function TargetProgress({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-muted">Tanpa target</span>;
  const reached = value >= 100;
  return (
    <div className="flex min-w-36 items-center gap-2">
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-hover"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Pencapaian target"
      >
        <div
          className={cn("h-full rounded-full", reached ? "bg-success-600" : "bg-primary-500")}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
      <span
        className={cn(
          "w-14 text-right text-xs font-medium tabular-nums",
          reached ? "text-success-text" : "text-foreground",
        )}
      >
        {value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
      </span>
    </div>
  );
}
