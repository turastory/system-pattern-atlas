import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded rows so the catalog does not load them; stage.test.ts checks it
 * against recordedRuns.ts (mttr/quarters 2025-Q3).
 */
export const THUMB = {
  /** Recovery minutes of 2025-Q3's incidents, in order of their start. */
  values: [
    25.783, 14.65, 31.45, 189.533, 182.033, 88.033, 98.083, 3640, 17.667, 40.483, 157.717, 84.633,
    88.083, 242.533, 156.217, 35.45, 87.133,
  ],
} as const;

/** An incident dot is grey; the mean red, the median blue. */
export const DOT = FAINT;
export const MEAN = STATE.fail.strong;
export const MEDIAN = STATE.probe.strong;

/** Log-scale axis over [lo, hi] minutes, mapped to [x0, x1] and clamped. */
export function logX(minutes: number, lo: number, hi: number, x0: number, x1: number): number {
  const t = (Math.log(minutes) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
  return x0 + Math.min(1, Math.max(0, t)) * (x1 - x0);
}

/** Linear axis over [0, hi], mapped to [x0, x1] and clamped. */
export function linX(value: number, hi: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, value / hi)) * (x1 - x0);
}

/** Mean and median of the first `count` values. */
export function running(values: readonly number[], count: number) {
  const shown = values.slice(0, Math.max(1, count));
  const sorted = [...shown].sort((a, b) => a - b);
  const mid = (sorted.length - 1) / 2;
  const median = (sorted[Math.floor(mid)]! + sorted[Math.ceil(mid)]!) / 2;
  const mean = shown.reduce((sum, value) => sum + value, 0) / shown.length;
  return { mean, median };
}

/** Minutes with one decimal: 304.675 becomes "304.7". */
export function minutes(value: number): string {
  return value.toFixed(1);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
