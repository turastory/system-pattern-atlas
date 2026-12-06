import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts (rd/incidents).
 */

/**
 * rd/incidents every 4 s from 20 s to 120 s: the p99 (seconds) of three routes over [20s]
 * windows, and the service process's CPU (CPU seconds per second).
 */
export const THUMB = {
  fromMs: 20_000,
  stepMs: 4_000,
  items: [
    0.025, 0.035, 0.0371, 0.038, 0.0362, 0.0249, 0.0248, 0.0248, 0.0246, 0.0246, 0.0246, 0.0246,
    0.0246, 0.0245, 0.0245, 0.0245, 0.0245, 0.0246, 0.0247, 0.0247, 0.0247, 0.0247, 0.0248, 0.0246,
    0.0246, 0.0246,
  ],
  search: [
    0.07, 0.0691, 0.0695, 0.07, 0.0705, 0.0715, 0.07, 0.0685, 0.0697, 0.0677, 0.0685, 0.0681,
    0.0685, 0.0683, 0.0682, 0.0691, 0.0689, 0.0679, 0.0666, 0.0637, 0.06, 0.0627, 0.0654, 0.0654,
    0.0646, 0.0646,
  ],
  cart: [
    0.0479, 0.048, 0.0483, 0.0473, 0.0474, 0.0479, 0.0478, 0.0479, 0.0475, 0.0464, 0.0465, 0.0471,
    0.275, 0.32, 0.32, 0.35, 0.32, 0.3504, 0.3714, 0.35, 0.32, 0.0496, 0.0483, 0.0482, 0.0482,
    0.0478,
  ],
  cpu: [
    0.0512, 0.0544, 0.0578, 0.0612, 0.0594, 0.0589, 0.0533, 0.0489, 0.045, 0.0389, 0.0378, 0.0389,
    0.0411, 0.0428, 0.0467, 0.0472, 0.0439, 0.0456, 0.0456, 0.0428, 0.0406, 0.0417, 0.0422, 0.0417,
    0.0433, 0.0433,
  ],
} as const;

/** Route colours: healthy routes ink and greys; a route in trouble turns to a state colour. */
export const ROUTE_COLOR = {
  "/api/items": "#9aa7c7",
  "/api/search": INK,
  "/api/cart": STATE.probe.strong,
  "/api/checkout": FAINT,
} as const;
export const TROUBLE = STATE.fail.strong;
export const SATURATED = STATE.block.strong;
export const CPU = FAINT;

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/** Seconds as whole milliseconds: 0.3504 becomes "350ms". */
export function ms(seconds: number): string {
  return `${Math.round(seconds * 1000)}ms`;
}

/** A ratio as a percentage with one decimal: 0.0519 becomes "5.2%". */
export function pct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

/** SVG path through points. */
export function path(points: readonly (readonly [number, number])[]): string {
  return points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join("");
}
