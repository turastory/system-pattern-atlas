import { FAINT, GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";

/*
 * A histogram on a TimeScale (see README.md): one stacked bar per fixed stretch of time, drawn in
 * the user units of the enclosing <Diagram>, so it lines up with TimeAxis, Deadline and TimeBand
 * on the same scale. Use it for arrivals over time (retries per 50 ms, requests per second).
 */

/** One bar: segments stacked from the baseline up. */
export interface TimeBin {
  readonly segments: readonly { readonly value: number; readonly tone: Tone }[];
}

/** Fill for a segment: `on` is the neutral grey of healthy counts, a state tone its colour. */
function binColor(tone: Tone): string {
  return tone === "on" ? "#c9ccd1" : tone === "idle" ? GRID : toneColor(tone);
}

/**
 * Bars for `bins[i]` covering [i * binMs, (i + 1) * binMs) on `scale`, baseline at `y`, `h`
 * tall at `max`. Bins past the axis are left out; a bar taller than `max` is clipped and gets a
 * small caret on top so the reader knows it goes on. `gap` is the space between bars as a share
 * of a bin's width.
 */
export function TimeBins({
  scale,
  binMs,
  bins,
  y,
  h,
  max,
  gap = 0.18,
  baseline = true,
}: {
  readonly scale: TimeScale;
  readonly binMs: number;
  readonly bins: readonly (TimeBin | null)[];
  readonly y: number;
  readonly h: number;
  readonly max: number;
  readonly gap?: number;
  readonly baseline?: boolean;
}) {
  const binW = (scale.w * binMs) / scale.maxMs;
  const barW = Math.max(0.6, binW * (1 - gap));
  const unit = h / Math.max(max, 1e-9);
  return (
    <g>
      {baseline ? (
        <path d={`M${scale.x} ${y}H${scale.x + scale.w}`} stroke={GRID} strokeWidth={1} />
      ) : null}
      {bins.map((bin, index) => {
        if (!bin || index * binMs >= scale.maxMs) return null;
        const x = timeX(scale, index * binMs) + (binW - barW) / 2;
        let top = y;
        let total = 0;
        return (
          <g key={index}>
            {bin.segments.map((segment, part) => {
              const room = Math.max(0, max - total);
              const value = Math.min(segment.value, room);
              total += segment.value;
              if (value <= 0) return null;
              const height = value * unit;
              top -= height;
              return (
                <rect
                  key={part}
                  x={x}
                  y={top}
                  width={barW}
                  height={height}
                  fill={binColor(segment.tone)}
                  data-tone={segment.tone}
                />
              );
            })}
            {total > max ? (
              <path
                d={`M${x} ${y - h - 1}L${x + barW / 2} ${y - h - 1 - Math.min(5, barW)}L${x + barW} ${y - h - 1}Z`}
                fill={FAINT}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
