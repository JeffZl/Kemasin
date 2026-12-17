import { cn } from "@/lib/utils";

/** Placeholder block for content that streams in behind <Suspense>. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-surface-hover", className)} />;
}

export function CardSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="card flex flex-col gap-3" aria-busy="true" aria-label="Memuat">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn("h-4", i % 3 === 2 ? "w-1/2" : "w-full")} />
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card p-0" aria-busy="true" aria-label="Memuat">
      <div className="border-b border-border p-4">
        <Skeleton className="h-10 w-full max-w-xs" />
      </div>
      <div className="flex flex-col divide-y divide-border">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3.5">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
