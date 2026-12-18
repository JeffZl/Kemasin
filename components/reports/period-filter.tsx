import Link from "next/link";
import { type Month, monthParam } from "@/lib/sales-team-rules";
import { presets } from "@/lib/report-rules";
import { cn } from "@/lib/utils";

/** From/to month pickers (a plain GET form) plus quick ranges. */
export function PeriodFilter({ from, to, current }: { from: Month; to: Month; current: Month }) {
  const dari = monthParam(from);
  const sampai = monthParam(to);
  return (
    <div className="card flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="dari" className="form-label">
            Dari bulan
          </label>
          <input id="dari" name="dari" type="month" defaultValue={dari} className="form-input" />
        </div>
        <div>
          <label htmlFor="sampai" className="form-label">
            Sampai bulan
          </label>
          <input
            id="sampai"
            name="sampai"
            type="month"
            defaultValue={sampai}
            className="form-input"
          />
        </div>
        <button type="submit" className="btn btn-secondary">
          Tampilkan
        </button>
      </form>
      <nav aria-label="Rentang cepat" className="flex flex-wrap gap-1">
        {presets(current).map((p) => {
          const active = p.dari === dari && p.sampai === sampai;
          return (
            <Link
              key={p.label}
              href={`/laporan?dari=${p.dari}&sampai=${p.sampai}`}
              aria-current={active ? "true" : undefined}
              className={cn("btn btn-sm", active ? "btn-primary" : "btn-ghost")}
            >
              {p.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
