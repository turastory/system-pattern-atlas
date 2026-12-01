import type { ReactNode } from "react";

import { INK, MUTED, toneColor, toneInk, type Tone } from "@/shared/sim/palette";

/*
 * A latency distribution with percentile markers (see README.md): where a timeout, a hedge
 * delay or an SLO sits against the replies a dependency actually gives. It goes under the
 * diagram like the time strips; the bars stretch with the width while labels stay crisp HTML.
 */

/** Counts per bin of width `maxMs / bins`; values at or past `maxMs` go to `overflow`. */
export function histogram(
  values: readonly number[],
  maxMs: number,
  bins: number,
): { readonly counts: number[]; readonly overflow: number } {
  const counts = Array.from({ length: bins }, () => 0);
  let overflow = 0;
  for (const value of values) {
    if (value >= maxMs) overflow += 1;
    else {
      const bin = Math.max(0, Math.floor((value / maxMs) * bins));
      counts[bin] = (counts[bin] ?? 0) + 1;
    }
  }
  return { counts, overflow };
}

export interface PercentileMarker {
  readonly at: number;
  /** e.g. `p99.9 239ms`. */
  readonly label: ReactNode;
  readonly tone?: Tone;
}

/**
 * Bars of `values` from 0 to `maxMs`, heights on a log scale so the tail stays visible. Bins at
 * or past `threshold.at` take the threshold's tone (attempts the limit would cut). Markers sit
 * above the bars, stacked into rows when they would collide; the threshold label sits below.
 */
export function PercentileStrip({
  values,
  maxMs,
  bins = 40,
  markers,
  threshold,
  title,
  height = 40,
  minGap = 0.14,
  format = (ms) => (ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`),
}: {
  readonly values: readonly number[];
  readonly maxMs: number;
  readonly bins?: number;
  readonly markers: readonly PercentileMarker[];
  readonly threshold?: { readonly at: number; readonly label: ReactNode; readonly tone?: Tone };
  readonly title: string;
  readonly height?: number;
  /** Share of the width two marker labels on one row keep apart; raise it on narrow stages. */
  readonly minGap?: number;
  readonly format?: (ms: number) => string;
}) {
  const { counts, overflow } = histogram(values, maxMs, bins);
  const all = [...counts, overflow];
  const top = Math.log1p(Math.max(1, ...all));
  const cutTone = threshold?.tone ?? "block";
  const share = (ms: number) => Math.min(1, Math.max(0, ms / maxMs));
  // Rows for marker labels: a label moves up a row while it is within `minGap` of one there.
  const rows: number[][] = [];
  const placed = markers
    .filter((marker) => Number.isFinite(marker.at))
    .map((marker) => {
      const at = share(marker.at);
      let row = rows.findIndex((taken) => taken.every((other) => Math.abs(other - at) > minGap));
      if (row === -1) row = rows.push([]) - 1;
      rows[row]?.push(at);
      return { marker, at, row };
    });
  const labelRow = 16;
  const pad = Math.max(1, rows.length) * labelRow;
  const column = 100 / (bins + 1.5);
  return (
    <div role="img" aria-label={title} className="relative" style={{ paddingTop: pad }}>
      <svg
        viewBox={`0 0 ${bins + 1.5} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className="block w-full"
        style={{ height }}
      >
        {all.map((count, index) => {
          if (count === 0) return null;
          const h = Math.max(1.5, (Math.log1p(count) / top) * (height - 2));
          const isOverflow = index === bins;
          const start = isOverflow ? maxMs : (index / bins) * maxMs;
          const cut = threshold !== undefined && start >= threshold.at;
          return (
            <rect
              key={index}
              x={index + (isOverflow ? 0.5 : 0) + 0.1}
              y={height - h}
              width={0.8}
              height={h}
              fill={cut ? toneColor(cutTone) : "#c9ccd1"}
            />
          );
        })}
      </svg>
      <div className="h-px w-full bg-slate-300" />
      {placed.map(({ marker, at, row }, index) => (
        <span
          key={index}
          className="pointer-events-none absolute flex -translate-x-1/2 flex-col items-center"
          style={{
            left: `${at * (100 - column * 1.5)}%`,
            top: (rows.length - 1 - row) * labelRow,
            bottom: 0,
          }}
        >
          <span
            className="font-mono text-[11px] leading-[14px] whitespace-nowrap tabular-nums"
            style={{ color: marker.tone ? toneInk(marker.tone) : MUTED }}
          >
            {marker.label}
          </span>
          <span
            className="w-px flex-1"
            style={{ background: marker.tone ? toneColor(marker.tone) : INK, opacity: 0.55 }}
          />
        </span>
      ))}
      {threshold ? (
        <span
          className="pointer-events-none absolute flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${share(threshold.at) * (100 - column * 1.5)}%`, top: pad - 4 }}
        >
          <span className="w-0.5" style={{ height: height + 8, background: toneColor(cutTone) }} />
          <span
            className="font-mono text-[11px] leading-[14px] font-semibold whitespace-nowrap"
            style={{ color: toneInk(cutTone) }}
          >
            {threshold.label}
          </span>
        </span>
      ) : null}
      <div className="mt-px flex justify-between font-mono text-[10px] leading-none text-slate-400">
        <span>0</span>
        <span>{format(maxMs)}+</span>
      </div>
    </div>
  );
}
