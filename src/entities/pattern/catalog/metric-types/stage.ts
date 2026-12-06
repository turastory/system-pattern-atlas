import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (mt/dist).
 */

/**
 * mt/dist in 40 ms bins from 0 to 1 s: observations per bin of each instance (from the 10 ms
 * buckets), the true 99th percentile of all 30,000, and the average of the three summary p99s.
 */
export const THUMB = {
  binS: 0.04,
  a: [9059, 8188, 700, 49, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  b: [1596, 6118, 1875, 358, 42, 11, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  c: [
    0, 0, 0, 4, 17, 69, 135, 202, 281, 264, 272, 191, 185, 107, 91, 50, 45, 27, 20, 16, 9, 5, 4, 3,
    1,
  ],
  trueP99: 0.5463,
  summaryAvgP99: 0.3602,
} as const;

/** Instance colours: a and b are the fast ones, c the slow one. */
export const INSTANCE_COLOR = {
  a: "#9aa7c7",
  b: STATE.probe.strong,
  c: STATE.block.strong,
} as const;
/** The true value is ink, a wrong estimate red, a histogram estimate blue. */
export const TRUE = INK;
export const WRONG = STATE.fail.strong;
export const ESTIMATE = STATE.probe.strong;
export const SERVED = FAINT;

/** Observations per bin of width `binS` from 0 to `maxS`, from per-bucket counts. */
export function rebin(
  buckets: readonly { readonly hi: number; readonly n: number }[],
  binS: number,
  maxS: number,
): number[] {
  const bins = Array.from({ length: Math.round(maxS / binS) }, () => 0);
  for (const { hi, n } of buckets) {
    if (hi > maxS + 1e-9) continue;
    const index = Math.min(bins.length - 1, Math.floor((hi - 1e-9) / binS));
    bins[index] = (bins[index] ?? 0) + n;
  }
  return bins;
}

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** Seconds as whole milliseconds with a unit: 0.5463 becomes "546ms". */
export function ms(seconds: number): string {
  return `${Math.round(seconds * 1000)}ms`;
}

/** Seconds as milliseconds with one decimal: 0.5457 becomes "545.7ms". */
export function ms1(seconds: number): string {
  return `${(seconds * 1000).toFixed(1)}ms`;
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
