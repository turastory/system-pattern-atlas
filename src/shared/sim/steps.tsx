import type { ReactNode } from "react";

import { FAINT, GRID, INK, MUTED, toneColor, toneInk, type Tone } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";

/*
 * Per-step values and shaded time ranges (see README.md). StepBars draws one bar per step of a
 * policy (the wait before each retry, the size of each batch) with an optional spread and an
 * upper limit; TimeBand shades a stretch of a TimeScale behind timeline rows (an outage). Both
 * draw in the user units of the enclosing <Diagram>.
 */

/** One step's bar: its value, tone and the text above and under it. */
export interface StepBar {
  readonly value: number;
  /** `on` is a neutral grey bar; a state tone colours it (the step in use now). */
  readonly tone?: Tone;
  /** Above the bar, in mono (the value with its unit). */
  readonly top?: ReactNode;
  /** Under the baseline (the step's name or number). */
  readonly under?: ReactNode;
}

/**
 * Bars for the steps of a policy, left to right, in the box (x, y, w, h) with the baseline at
 * y + h. `max` is the top of the scale. `spread` ([low, high] factors) draws a whisker for the
 * range a value can land in, e.g. [0.8, 1.2] for ±20% jitter. `limit` is a dashed line across
 * every bar with its config name at the left, over the shorter first bars, e.g.
 * `maxBackoff 500ms`; a limit above `max` is drawn at the
 * top, dimmed, so the reader still sees it exists.
 */
export function StepBars({
  x,
  y,
  w,
  h,
  bars,
  max,
  spread,
  limit,
  fontSize = 11,
  gap = 0.35,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bars: readonly StepBar[];
  readonly max: number;
  readonly spread?: readonly [number, number] | null;
  readonly limit?: { readonly value: number; readonly label: ReactNode } | null;
  readonly fontSize?: number;
  /** Space between bars as a share of each slot. */
  readonly gap?: number;
}) {
  const base = y + h;
  const valueY = (value: number) => base - (Math.min(value, max) / max) * h;
  const slot = w / Math.max(1, bars.length);
  const barW = slot * (1 - gap);
  const limitOver = limit ? limit.value > max : false;
  return (
    <g>
      <path d={`M${x} ${base}H${x + w}`} stroke={GRID} strokeWidth={1} />
      {bars.map((bar, index) => {
        const cx = x + slot * (index + 0.5);
        const top = valueY(bar.value);
        const tone = bar.tone ?? "on";
        const fill = tone === "on" ? "#c9ccd1" : tone === "idle" ? GRID : toneColor(tone);
        const low = spread ? valueY(bar.value * spread[0]) : top;
        const high = spread ? valueY(bar.value * spread[1]) : top;
        return (
          <g key={index} data-tone={tone}>
            <rect
              x={cx - barW / 2}
              y={top}
              width={barW}
              height={Math.max(0.5, base - top)}
              rx={1.5}
              fill={fill}
            />
            {spread ? (
              <path
                d={`M${cx} ${low}V${high}M${cx - barW * 0.18} ${low}h${barW * 0.36}M${cx - barW * 0.18} ${high}h${barW * 0.36}`}
                stroke={tone === "on" ? MUTED : toneColor(tone)}
                strokeWidth={1.1}
              />
            ) : null}
            {bar.top !== undefined ? (
              <text
                x={cx}
                y={Math.min(top, high) - fontSize * 0.6}
                fontSize={fontSize}
                fontWeight={600}
                textAnchor="middle"
                fill={tone === "on" ? INK : toneInk(tone)}
                className="font-mono tabular-nums"
              >
                {bar.top}
              </text>
            ) : null}
            {bar.under !== undefined ? (
              <text
                x={cx}
                y={base + fontSize * 1.2}
                fontSize={fontSize - 1}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={MUTED}
                className="font-mono tabular-nums"
              >
                {bar.under}
              </text>
            ) : null}
          </g>
        );
      })}
      {limit ? (
        <g opacity={limitOver ? 0.55 : 1}>
          <path
            d={`M${x} ${valueY(limit.value)}H${x + w}`}
            stroke={INK}
            strokeWidth={1.2}
            strokeDasharray="5 3"
          />
          <text
            x={x}
            y={valueY(limit.value) - fontSize * 0.55}
            fontSize={fontSize}
            fontWeight={600}
            textAnchor="start"
            fill={limitOver ? FAINT : INK}
            className="font-mono"
          >
            {limit.label}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/**
 * A stretch of a TimeScale shaded from y1 to y2 behind timeline rows, e.g. an outage that every
 * row lived through. Clamped to the axis; nothing is drawn when it lies outside it.
 */
export function TimeBand({
  scale,
  from,
  to,
  y1,
  y2,
  tone = "fail",
  opacity = 0.1,
}: {
  readonly scale: TimeScale;
  readonly from: number;
  readonly to: number;
  readonly y1: number;
  readonly y2: number;
  readonly tone?: Tone;
  readonly opacity?: number;
}) {
  if (to <= 0 || from >= scale.maxMs || to <= from) return null;
  const x1 = timeX(scale, from);
  const x2 = timeX(scale, to);
  return (
    <rect
      x={x1}
      y={y1}
      width={Math.max(0.5, x2 - x1)}
      height={y2 - y1}
      fill={toneColor(tone)}
      opacity={opacity}
    />
  );
}
