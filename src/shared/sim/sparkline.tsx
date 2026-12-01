import type { ReactNode } from "react";

import { FAINT, GRID, MUTED, toneColor, type Tone } from "@/shared/sim/palette";

/*
 * A small trace drawn inside a Diagram, next to the part whose setting it follows (see
 * README.md): an adaptive concurrency limit, a pool size, a rate. Unlike LineStrip it sits in
 * Diagram units, so it can hang under a node, and it can use a log scale when the value moves
 * over orders of magnitude (1000 down to 14). The newest value is at the right with a dot.
 */

export interface SparkSeries {
  /** Oldest first. `null` leaves a gap. */
  readonly values: readonly (number | null)[];
  readonly tone: Tone;
  readonly weight?: number;
  readonly dashed?: boolean;
}

export function Sparkline({
  x,
  y,
  w,
  h,
  series,
  min,
  max,
  length,
  log = false,
  topLabel,
  bottomLabel,
  labelSize = 10,
}: {
  /** Top-left corner. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The first series gets the end dot. */
  readonly series: readonly SparkSeries[];
  readonly min: number;
  readonly max: number;
  /** Points across the width; shorter series are right-aligned so the trace scrolls in. */
  readonly length: number;
  /** Log scale (min must be above 0). */
  readonly log?: boolean;
  /** Scale ends, drawn left of the trace in mono. */
  readonly topLabel?: ReactNode;
  readonly bottomLabel?: ReactNode;
  readonly labelSize?: number;
}) {
  const scale = (value: number) => {
    const clamped = Math.min(max, Math.max(min, value));
    const share = log
      ? (Math.log(clamped) - Math.log(min)) / (Math.log(max) - Math.log(min))
      : (clamped - min) / (max - min);
    return y + h - share * h;
  };
  const step = w / Math.max(1, length - 1);
  const pathOf = (values: readonly (number | null)[]) => {
    const offset = length - values.length;
    let d = "";
    let pen = false;
    values.forEach((value, index) => {
      if (value === null) {
        pen = false;
        return;
      }
      const px = x + (offset + index) * step;
      d += `${pen ? "L" : "M"}${px.toFixed(1)} ${scale(value).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const head = series[0];
  const last = head?.values.at(-1);
  return (
    <g>
      <path d={`M${x} ${y}H${x + w}M${x} ${y + h}H${x + w}`} stroke={GRID} strokeWidth={1} />
      {series.map((line, index) => (
        <path
          key={index}
          d={pathOf(line.values)}
          fill="none"
          stroke={line.tone === "idle" ? FAINT : toneColor(line.tone)}
          strokeWidth={line.weight ?? 1.4}
          strokeDasharray={line.dashed ? "3 2" : undefined}
          strokeLinejoin="round"
        />
      ))}
      {head && last !== undefined && last !== null ? (
        <circle cx={x + w} cy={scale(last)} r={2.6} fill={toneColor(head.tone)} />
      ) : null}
      {[
        [topLabel, y],
        [bottomLabel, y + h],
      ].map(([label, ly], index) =>
        label !== undefined ? (
          <text
            key={index}
            x={x - 4}
            y={ly as number}
            fontSize={labelSize}
            textAnchor="end"
            dominantBaseline="middle"
            fill={MUTED}
            className="font-mono tabular-nums"
          >
            {label as ReactNode}
          </text>
        ) : null,
      )}
    </g>
  );
}
