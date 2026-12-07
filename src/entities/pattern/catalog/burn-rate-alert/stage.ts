import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts (the sharp case's 5m error ratio every 120 s from -600 s to 5,400 s, and the
 * firing intervals of the 1h window alone and of the 1h and 5m pair).
 */
export const THUMB = {
  fromS: -600,
  stepS: 120,
  ratio5m: [
    0.00007, 0, 0.000105, 0.000175, 0.00007, 0.00007, 0.084316, 0.168386, 0.198632, 0.196491,
    0.198456, 0.199544, 0.199789, 0.198912, 0.197263, 0.197965, 0.200246, 0.202702, 0.202947,
    0.200211, 0.201088, 0.118526, 0.031404, 0.000035, 0.000035, 0.00007, 0.000175, 0.000175,
    0.00014, 0.000175, 0.000246, 0.000246, 0.00014, 0.00014, 0.000105, 0.00014, 0.000105, 0.00014,
    0.000175, 0.000175, 0.000246, 0.000316, 0.000175, 0.000175, 0.000211, 0.000316, 0.000211,
    0.000281, 0.000175, 0.000105, 0.00007,
  ],
  /** The outage: 0 s to 1,800 s. */
  caseEndS: 1800,
  single: [255, 5145],
  fastpair: [255, 2070],
} as const;

/** Error ratio lines are blue; over a strategy's line, red. Firing bars are red. */
export const UNDER = STATE.probe.strong;
export const OVER = STATE.fail.strong;
export const FIRE = STATE.fail.strong;
export const FIRE_SOFT = STATE.fail.soft;
export const GUIDE = FAINT;
export const TEXT = INK;
/** The case window is shaded. */
export const BAND = "#eef0f6";

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** The part of [from, to) that lies inside [min, max], or null when none does. */
export function clip(
  [from, to]: readonly [number, number],
  min: number,
  max: number,
): readonly [number, number] | null {
  const a = Math.max(from, min);
  const b = Math.min(to, max);
  return a < b ? [a, b] : null;
}

/** A share as a percentage: 0.01967 becomes "1.97%", 0.2 becomes "20%". */
export function pct(share: number, digits = 2): string {
  return `${Number((share * 100).toFixed(digits))}%`;
}

/** Seconds split into hours, minutes and seconds, for locale-specific labels. */
export function hms(seconds: number): { h: number; m: number; s: number } {
  const total = Math.round(seconds);
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}
