import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts (bad requests so far every 5 s, from 5 s to 300 s).
 */
export const THUMB = {
  stepS: 5,
  bad: [
    0, 0, 0, 0, 0, 0, 0, 0, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40,
    40, 40, 241, 241, 241, 241, 261, 281, 301, 321, 321, 321, 321, 321, 321, 321, 321, 321, 321,
    321, 321, 321, 321, 321, 321, 321, 321, 321, 321, 321, 321, 321, 321, 321,
  ],
  /** 1% of the run's 28,001 requests. */
  budget: 280.01,
  /** Requests a second over the run: 40, 200 from 100 s to 200 s, 40. */
  traffic: [
    [0, 40],
    [100, 200],
    [200, 40],
  ],
} as const;

/** Within budget the line is blue; past it, red. The budget is dashed grey. */
export const WITHIN = STATE.probe.strong;
export const OVER = STATE.fail.strong;
export const HELD = STATE.block.strong;
export const GUIDE = FAINT;
export const TEXT = INK;
/** Incident windows are shaded. */
export const BAND = "#eef0f6";
export const TRAFFIC_FILL = "#e3e6ee";

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** A share as a whole percentage: 0.7178 becomes "72%". */
export function pct0(share: number): string {
  return `${Math.round(share * 100)}%`;
}

/** Minutes with up to two decimals: 43.2 stays "43.2", 432 stays "432". */
export function minutes(value: number): string {
  return `${Number(value.toFixed(2))}`;
}
