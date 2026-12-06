import type { Request, Run } from "@/entities/pattern/catalog/percentiles/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the model scenes and the card thumbnail. */

/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 2000;

export interface Plot {
  readonly x: number;
  readonly w: number;
  /** Baseline (0 ms) y. */
  readonly base: number;
  readonly h: number;
  readonly maxMs: number;
}

/** y of a latency on the plot, clipped to its top. */
export function latencyY(plot: Plot, ms: number): number {
  return plot.base - (Math.min(ms, plot.maxMs) / plot.maxMs) * plot.h;
}

/** x of an arrival time on the plot. */
export function arrivalX(plot: Plot, run: Run, atMs: number): number {
  return plot.x + (atMs / run.params.durationMs) * plot.w;
}

/** A request's dot: amber when it arrived during a pause. */
export function dotTone(request: Request): Tone {
  return request.isStalled ? "block" : "on";
}

/**
 * Where a sorted latency sits on a percentile axis spaced by nines: 0 at the fastest, then 90%,
 * 99% and 99.9% at equal steps, so the slow tail gets as much room as the rest.
 */
export function ninesX(q: number): number {
  return Math.log10(1 / (1 - Math.min(q, 0.9995))) / 3;
}

/** Two labels' y on one side of a plot, kept at least `gap` apart; the upper one moves up. */
export function spreadLabels(lowerY: number, upperY: number, gap: number): number {
  return Math.min(upperY, lowerY - gap);
}
