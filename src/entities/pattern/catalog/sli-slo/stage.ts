import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts (the availability SLI so far every 10 s, from 10 s to 300 s,
 * rounded to 5 decimals).
 */
export const THUMB = {
  stepS: 10,
  nginx: [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.99937, 0.99882, 0.99833, 0.99789, 0.9975,
    0.99714, 0.99727, 0.99739, 0.9975, 0.97752, 0.97838, 0.97918, 0.97993, 0.98062, 0.98127,
  ],
  app: [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.99944, 0.99888, 0.99838, 0.99794, 0.99754,
    0.99718, 0.99726, 0.99738, 0.99749, 0.99754, 0.99764, 0.99773, 0.99781, 0.99789, 0.99796,
  ],
  /** The dashed target, and the bottom of the axis. */
  objective: 0.99,
  floor: 0.97,
};

/** Over the objective the line is blue; under it, red. Targets are dashed grey. */
export const MET = STATE.probe.strong;
export const MISSED_COLOR = STATE.fail.strong;
export const GUIDE = FAINT;
export const TEXT = INK;
/** Fault windows are shaded. */
export const BAND = "#eef0f6";

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** A share as a percentage with `digits` decimals: 0.997966 becomes "99.80%". */
export function pct(share: number, digits = 2): string {
  return `${(share * 100).toFixed(digits)}%`;
}

/** Seconds as milliseconds with one decimal: 0.0585 becomes "58.5ms". */
export function ms1(seconds: number): string {
  return `${(seconds * 1000).toFixed(1)}ms`;
}

/** A count with thousands separators: 29441 becomes "29,441". */
export function count(n: number): string {
  return n.toLocaleString("en-US");
}
