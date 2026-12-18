import { formatCompactCurrency, formatCurrency } from "@/lib/utils";

export type ChartMonth = { key: string; label: string; sales: number; target: number };

const W = 640;
const H = 220;
const M = { top: 24, right: 8, bottom: 28, left: 64 };

/** A rounded-up axis maximum and its tick step (1, 2 or 5 × 10ⁿ). */
function niceScale(max: number, ticks = 4) {
  if (max <= 0) return { max: 1, step: 1 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return { max: Math.ceil(max / step) * step, step };
}

/** Just above the bar, or above the target tick when the two would touch. */
function labelY(barTop: number, targetY: number | null) {
  const above = barTop - 6;
  return targetY !== null && Math.abs(above - targetY) < 14 ? Math.min(above, targetY) - 8 : above;
}

/** Top-rounded bar anchored to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/**
 * Net sales per month as bars, the month's target as a dashed tick over each bar.
 * One axis, one measure. The selected month carries the only value label.
 */
export function TargetChart({ data, selected }: { data: ChartMonth[]; selected: string }) {
  const { max, step } = niceScale(Math.max(...data.flatMap((d) => [d.sales, d.target])));
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const band = plotW / data.length;
  const barW = Math.min(40, band * 0.5);
  const y = (v: number) => M.top + plotH - (Math.max(0, v) / max) * plotH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary-500" aria-hidden />
          Penjualan bersih
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="4" aria-hidden className="text-foreground">
            <line
              x1="0"
              y1="2"
              x2="16"
              y2="2"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="4 2"
            />
          </svg>
          Target
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label="Penjualan bersih dan target per bulan"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={M.left}
              x2={W - M.right}
              y1={y(t)}
              y2={y(t)}
              className={t === 0 ? "stroke-border-strong" : "stroke-border"}
              strokeWidth="1"
            />
            <text
              x={M.left - 8}
              y={y(t)}
              dy="0.32em"
              textAnchor="end"
              className="fill-muted text-[11px]"
            >
              {formatCompactCurrency(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = M.left + band * i + band / 2;
          const top = y(d.sales);
          const isSelected = d.key === selected;
          return (
            <g key={d.key} className="group">
              <title>
                {`${d.label}: penjualan ${formatCurrency(d.sales)}, target ${d.target > 0 ? formatCurrency(d.target) : "belum diatur"}`}
              </title>
              <rect
                x={M.left + band * i}
                y={M.top}
                width={band}
                height={plotH}
                className="fill-transparent group-hover:fill-surface-hover"
              />
              <path
                d={barPath(cx - barW / 2, top, barW, M.top + plotH - top)}
                className="fill-primary-500"
              />
              {d.target > 0 ? (
                <line
                  x1={cx - barW / 2 - 6}
                  x2={cx + barW / 2 + 6}
                  y1={y(d.target)}
                  y2={y(d.target)}
                  className="stroke-foreground"
                  strokeWidth="2"
                  strokeDasharray="4 2"
                />
              ) : null}
              {isSelected ? (
                <text
                  x={cx}
                  y={labelY(top, d.target > 0 ? y(d.target) : null)}
                  textAnchor="middle"
                  className="fill-foreground text-[11px] font-medium"
                >
                  {formatCompactCurrency(d.sales)}
                </text>
              ) : null}
              <text
                x={cx}
                y={H - 8}
                textAnchor="middle"
                className={
                  isSelected ? "fill-foreground text-[11px] font-medium" : "fill-muted text-[11px]"
                }
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
