import type { LineTone, SceneSpec } from "@/entities/pattern/catalog/replication-lag/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both draw recorded lag
 * samples as lines on a time-by-value chart.
 */

/** The chart box in diagram units. */
export interface Chart {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const chartX = (chart: Chart, spec: Pick<SceneSpec, "spanMs">, ms: number): number =>
  chart.x + (Math.max(0, Math.min(ms, spec.spanMs)) / spec.spanMs) * chart.w;

export const chartY = (chart: Chart, spec: Pick<SceneSpec, "max">, value: number): number =>
  chart.y + chart.h - (Math.max(0, Math.min(value, spec.max)) / spec.max) * chart.h;

/**
 * An SVG path through the points, broken where the server reported NULL so a missing
 * measurement shows as a gap rather than as zero.
 */
export function linePath(
  chart: Chart,
  spec: Pick<SceneSpec, "spanMs" | "max">,
  points: readonly (readonly [number, number | null])[],
): string {
  let path = "";
  let pen = false;
  for (const [ms, value] of points) {
    if (value === null) {
      pen = false;
      continue;
    }
    const x = chartX(chart, spec, ms).toFixed(1);
    const y = chartY(chart, spec, value).toFixed(1);
    path += `${pen ? "L" : "M"}${x} ${y}`;
    pen = true;
  }
  return path;
}

export const lineTone = (tone: LineTone): Tone => tone;

/** A value with its unit: "1.0 ms", "5.1 s", "21 s"; NULL as the server prints it. */
export function formatValue(value: number | null, unit: "ms" | "s", whole = false): string {
  if (value === null) return "NULL";
  return `${whole ? Math.round(value) : value.toFixed(1)} ${unit}`;
}

/** Ticks for the time axis: start, middle and end, in seconds. */
export const timeTicks = (spanMs: number): readonly number[] => [0, spanMs / 2, spanMs];
