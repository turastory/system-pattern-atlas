import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts (every other point, from 2 s to 250 s in steps of 4 s).
 */
export const THUMB = {
  stepS: 4,
  firstS: 2,
  latency: [
    0.04, 0.045, 0.0465, 0.0483, 0.0488, 0.1855, 0.1958, 0.1981, 0.1987, 0.1983, 0.1978, 0.1976,
    0.1983, 0.1968, 0.1874, 0.0477, 0.0481, 0.0479, 0.0488, 0.0494, 0.0595, 0.0569, 0.0495, 0.0496,
    0.0495, 0.0463, 0.0466, 0.0487, 0.0545, 0.0545, 0.0714, 0.0671, 0.0633, 0.0492, 0.0482, 0.0493,
    0.0485, 0.0479, 0.0485, 0.0477, 0.0479, 0.0471, 0.0477, 0.0488, 0.0491, 0.0476, 0.0478, 0.047,
    0.047, 0.0481, 0.048, 0.0476, 0.0473, 0.0492, 0.0655, 0.0953, 0.3823, 0.9678, 1.0226, 1.3978,
    0.0484, 0.0476, 0.0481,
  ],
  traffic: [
    18.74, 58.74, 99.84, 100.1111, 100.1111, 99.5556, 99.8889, 100.0778, 100.5556, 100.4444,
    99.8889, 100, 100.1111, 100.3333, 100.5556, 100, 100, 100, 98.5681, 96.828, 99.8889, 100.1668,
    99.8889, 99.7778, 100, 100.1111, 100, 100, 100, 100.1888, 126.7778, 193.4266, 250.1111,
    249.8889, 249.7778, 249.7778, 249.6667, 250.3338, 190, 123.3333, 99.8889, 100.1111, 100.0556,
    104, 117.2682, 138, 159.3333, 180.8889, 202, 223.1111, 244.6667, 265.8889, 287.5556, 308.6667,
    329.7778, 349, 357.3333, 357.7778, 293.2222, 180.6667, 100, 100.1111, 100,
  ],
  errors: [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.1625, 0.3241, 0.406, 0.4373, 0.3882,
    0.3953, 0.3733, 0.2875, 0.1356, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  saturation: [
    0.052, 0.1593, 0.2708, 0.2746, 0.277, 0.3489, 0.5061, 0.6672, 0.6864, 0.6606, 0.6569, 0.6303,
    0.6575, 0.5139, 0.3471, 0.281, 0.2801, 0.2786, 0.2316, 0.1846, 0.1644, 0.1577, 0.1738, 0.1714,
    0.1741, 0.1906, 0.2372, 0.279, 0.2825, 0.2778, 0.3582, 0.5486, 0.7099, 0.7064, 0.6959, 0.6991,
    0.7018, 0.7051, 0.5428, 0.3469, 0.2736, 0.2729, 0.2759, 0.2928, 0.3284, 0.3831, 0.4476, 0.4999,
    0.5592, 0.6198, 0.6765, 0.7343, 0.7895, 0.8574, 0.9154, 0.9668, 0.9921, 0.996, 0.8163, 0.5016,
    0.2799, 0.2749, 0.2734,
  ],
  /** Alert thresholds of golden-rules.yml, same order as SIGNALS. */
  threshold: { latency: 0.1, traffic: 150, errors: 0.01, saturation: 0.8 },
} as const;

/** Under the threshold the line is blue; over it, red. Thresholds are dashed grey. */
export const UNDER = STATE.probe.strong;
export const OVER = STATE.fail.strong;
export const GUIDE = FAINT;
export const TEXT = INK;
/** Incident windows are shaded. */
export const BAND = "#eef0f6";

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/**
 * The segments between consecutive finite points, each marked over when its later point is over
 * `threshold`: drawn one by one, the line turns red where the signal crossed.
 */
export function segments<T extends { readonly v: number }>(
  points: readonly T[],
  threshold: number,
): { readonly from: T; readonly to: T; readonly isOver: boolean }[] {
  const finite = points.filter((p) => Number.isFinite(p.v));
  return finite.slice(1).map((to, i) => ({ from: finite[i]!, to, isOver: to.v > threshold }));
}

/** Seconds as milliseconds with one decimal: 0.0224 becomes "22.4ms". */
export function ms1(seconds: number): string {
  return `${(seconds * 1000).toFixed(1)}ms`;
}

/** Seconds as whole milliseconds: 0.1987 becomes "199ms". */
export function ms(seconds: number): string {
  return `${Math.round(seconds * 1000)}ms`;
}

/** A share as a percentage with one decimal: 0.4373 becomes "43.7%". */
export function pct(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
