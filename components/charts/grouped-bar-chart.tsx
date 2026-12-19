import { barPath, niceScale } from "@/lib/chart";
import { cn, formatCompactCurrency, formatCurrency } from "@/lib/utils";

/** Series colours in fixed order; a series keeps its colour whatever else is shown. */
const SERIES_FILL = ["fill-chart-1", "fill-chart-2"] as const;
const SERIES_BG = ["bg-chart-1", "bg-chart-2"] as const;

export type GroupedBarDatum = { key: string; label: string; title: string; values: number[] };

const W = 720;
const H = 240;
const M = { top: 24, right: 8, bottom: 28, left: 64 };
const GAP = 2;

/**
 * Up to two Rupiah series per month as side-by-side bars on one axis. With two series a
 * legend names them; the last month carries the only value labels; each month has a tooltip.
 */
export function GroupedBarChart({
  series,
  data,
  label,
}: {
  series: string[];
  data: GroupedBarDatum[];
  label: string;
}) {
  const { max, step } = niceScale(Math.max(0, ...data.flatMap((d) => d.values)));
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const band = plotW / Math.max(1, data.length);
  const barW = Math.min(28, (band * 0.7 - GAP * (series.length - 1)) / series.length);
  const groupW = barW * series.length + GAP * (series.length - 1);
  const y = (v: number) => M.top + plotH - (Math.max(0, v) / max) * plotH;
  // Neighbouring labels are wider than a bar: when two tops are close, the second label
  // moves up a line instead of overlapping the first.
  const labelY = (values: number[], s: number) => {
    const top = y(values[s]);
    const prev = s > 0 ? y(values[s - 1]) : null;
    return prev !== null && Math.abs(top - prev) < 14 ? Math.min(top, prev) - 18 : top - 6;
  };
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const showEvery = data.length > 12 ? 2 : 1;

  return (
    <figure className="flex flex-col gap-3">
      {series.length > 1 ? (
        <figcaption className="flex flex-wrap items-center gap-4 text-xs text-muted">
          {series.map((name, i) => (
            <span key={name} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-sm", SERIES_BG[i])} aria-hidden />
              {name}
            </span>
          ))}
        </figcaption>
      ) : null}
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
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
          const x0 = M.left + band * i + (band - groupW) / 2;
          const last = i === data.length - 1;
          return (
            <g key={d.key} className="group">
              <title>{d.title}</title>
              <rect
                x={M.left + band * i}
                y={M.top}
                width={band}
                height={plotH}
                className="fill-transparent group-hover:fill-surface-hover"
              />
              {d.values.map((v, s) => {
                const x = x0 + s * (barW + GAP);
                const top = y(v);
                return (
                  <g key={series[s]}>
                    <path
                      d={barPath(x, top, barW, M.top + plotH - top)}
                      className={SERIES_FILL[s]}
                    />
                    {last && v > 0 ? (
                      <text
                        x={x + barW / 2}
                        y={labelY(d.values, s)}
                        textAnchor="middle"
                        className="fill-foreground text-[10px] font-medium"
                      >
                        {formatCompactCurrency(v)}
                      </text>
                    ) : null}
                  </g>
                );
              })}
              {i % showEvery === 0 || last ? (
                <text
                  x={M.left + band * i + band / 2}
                  y={H - 8}
                  textAnchor="middle"
                  className="fill-muted text-[11px]"
                >
                  {d.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** "Penjualan Rp X, pembelian Rp Y" for a month's tooltip. */
export function seriesTitle(label: string, series: string[], values: number[]) {
  return `${label}: ${series.map((s, i) => `${s.toLowerCase()} ${formatCurrency(values[i])}`).join(", ")}`;
}
