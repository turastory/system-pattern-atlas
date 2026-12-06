import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded run so the catalog does not load it; stage.test.ts checks it against
 * recordedRuns.ts.
 */
export const THUMB = {
  fromS: 30,
  toS: 150,
  /** Users' successful requests per second, every 2 s from 30 s. */
  usersOk: [
    20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 19, 20, 20, 20, 20, 20, 20, 20, 20, 20,
    20, 20, 20, 20, 20, 20,
  ],
  /** probe_success of the 15 s public probe, every 5 s from 30 s. */
  probe: [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1],
} as const;

/** A passing probe or a healthy target is green, a failing one red; lines are blue. */
export const PASS = "#5aa469";
export const FAIL = STATE.fail.strong;
export const LINE = STATE.probe.strong;
export const GUIDE = FAINT;
export const BAND = "#eef0f6";

/** x of `value` on an axis from `x0` to `x1` over [min, max], clamped. */
export function axisX(value: number, min: number, max: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, (value - min) / (max - min))) * (x1 - x0);
}

/**
 * Consecutive points with the same value merged into spans [from, to) with that value. Each
 * point holds until the next one; NaN points are dropped.
 */
export function spans(
  points: readonly { readonly s: number; readonly v: number }[],
  endS: number,
): { readonly from: number; readonly to: number; readonly v: number }[] {
  const out: { from: number; to: number; v: number }[] = [];
  const finite = points.filter((p) => Number.isFinite(p.v));
  finite.forEach((p, i) => {
    const to = finite[i + 1]?.s ?? endS;
    const last = out.at(-1);
    if (last && last.v === p.v && last.to === p.s) last.to = to;
    else out.push({ from: p.s, to, v: p.v });
  });
  return out;
}

/** Seconds with one decimal and a unit: 11.49 becomes "11.5". */
export function s1(seconds: number): string {
  return seconds.toFixed(1);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
