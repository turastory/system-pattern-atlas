import { FAINT, MUTED, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_P99 instead of the recorded runs so the catalog does not load them; stage.test.ts checks
 * it against recordedRuns.ts (tp/metrics shop p99).
 */

/** tp/metrics: the shop's p99 in seconds every 5 s from 10 s to 100 s after the load started. */
export const THUMB_P99: readonly (readonly [number, number])[] = [
  [10, 0.037],
  [15, 0.025],
  [20, 0.025],
  [25, 0.03],
  [30, 0.032],
  [35, 0.234],
  [40, 0.461],
  [45, 0.479],
  [50, 0.485],
  [55, 0.487],
  [60, 0.489],
  [65, 0.486],
  [70, 0.479],
  [75, 0.462],
  [80, 0.437],
  [85, 0.043],
  [90, 0.032],
  [95, 0.036],
  [100, 0.039],
];

/** The incident window in seconds from the load start. */
export const THUMB_INCIDENT = [30, 60] as const;

/** Card loop: the chart draws over `drawMs`, the link drops, then the end holds. */
export const THUMB_TIMING = { drawMs: 4_000, periodMs: 7_000, stillAtMs: 6_000 } as const;

/** Healthy data is grey or ink, the incident amber, errors red, the joining trace_id blue. */
export const ERROR = STATE.fail.strong;
export const INCIDENT = STATE.block.soft;
export const INCIDENT_MARK = STATE.block.strong;
export const LINKED = STATE.probe.strong;
export const IDLE = FAINT;
export const TEXT = MUTED;

/** x of `t` on an axis from `x0` to `x1` over [t0, t1], clamped. */
export function scaleX(t: number, t0: number, t1: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) * (x1 - x0);
}

/** SVG points of a series up to time `until`, on a chart box. */
export function linePoints(
  series: readonly (readonly [number, number])[],
  until: number,
  box: { x0: number; x1: number; y0: number; y1: number; t0: number; t1: number; vMax: number },
): string {
  return series
    .filter(([t]) => t <= until)
    .map(([t, v]) => {
      const x = scaleX(t, box.t0, box.t1, box.x0, box.x1);
      const y = box.y1 - Math.min(1, v / box.vMax) * (box.y1 - box.y0);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

/** Bytes as KB or MB with one decimal: 107140 becomes "107.1 KB". */
export function humanBytes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} MB`;
  return `${(n / 1000).toFixed(1)} KB`;
}

/** The first eight hex digits of a trace ID. */
export function shortId(id: string): string {
  return id.slice(0, 8);
}
