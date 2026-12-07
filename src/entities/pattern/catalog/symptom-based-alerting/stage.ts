import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts (the client's error ratio every 6 s from 2 s to 344 s, and the firing runs of
 * the cause and symptom alerts).
 */
export const THUMB = {
  firstS: 2,
  stepS: 6,
  errorRatio: [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0814, 0.1815, 0.2708,
    0.3091, 0.3077, 0.2998, 0.2925, 0.2968, 0.3013, 0.3007, 0.2116, 0.1143, 0.0226, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  cause: [
    [69, 103],
    [247, 302],
  ],
  symptom: [[153, 220]],
  /** Incident windows, s from the load start. */
  windows: [
    [40, 100],
    [140, 200],
    [240, 300],
  ],
  endS: 344,
} as const;

/** Lines are blue, over a threshold red. Firing blocks: causes amber, symptoms red. */
export const UNDER = STATE.probe.strong;
export const OVER = STATE.fail.strong;
export const CAUSE = STATE.block.strong;
export const SYMPTOM = STATE.fail.strong;
export const GUIDE = FAINT;
export const TEXT = INK;
/** Incident windows are shaded. */
export const BAND = "#eef0f6";

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** A share as a percentage with one decimal: 0.3091 becomes "30.9%". */
export function pct(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}

/** Seconds as milliseconds with one decimal: 0.0632 becomes "63.2ms". */
export function ms1(seconds: number): string {
  return `${(seconds * 1000).toFixed(1)}ms`;
}
