import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type Month, monthLabel, monthParam, shiftMonth } from "@/lib/sales-team-rules";

/** Previous / next month links that keep the current page. */
export function MonthNav({ basePath, month }: { basePath: string; month: Month }) {
  const href = (m: Month) => `${basePath}?bulan=${monthParam(m)}`;
  return (
    <nav aria-label="Pilih bulan" className="flex items-center gap-1">
      <Link
        href={href(shiftMonth(month, -1))}
        className="btn btn-ghost btn-sm"
        aria-label="Bulan sebelumnya"
      >
        <ChevronLeft aria-hidden />
      </Link>
      <span
        className="min-w-36 text-center text-sm font-medium text-foreground"
        data-testid="month-label"
      >
        {monthLabel(month)}
      </span>
      <Link
        href={href(shiftMonth(month, 1))}
        className="btn btn-ghost btn-sm"
        aria-label="Bulan berikutnya"
      >
        <ChevronRight aria-hidden />
      </Link>
    </nav>
  );
}
