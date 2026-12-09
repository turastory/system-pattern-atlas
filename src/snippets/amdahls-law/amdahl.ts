/**
 * Amdahl's law for a fixed amount of work.
 *
 * - `speedup(s, n)`: with a share `s` of the one-processor run time that cannot run in parallel,
 *   n processors finish in s + (1 - s) / n of the time, so the speedup is 1 / (s + (1 - s) / n).
 *   It never passes `limit(s)` = 1 / s, however many processors are added.
 * - `fitSerial(points)`: the s that best fits measured speedups. With y = 1/speedup - 1/n and
 *   x = 1 - 1/n, the law says y = s x, so least squares gives s = Σxy / Σx².
 * - `processorsFor(s, target)`: the fewest processors that reach a target speedup, or
 *   undefined when the target is at or above the limit.
 *
 * s is a share of time, not of code: a serial step that is slower per item than the parallel
 * part weighs more than its share of the items. Fit it from measurements (amdahl.go's Job and
 * the recorded runs on this page).
 */
export interface Point {
  readonly n: number;
  readonly speedup: number;
}

export const speedup = (s: number, n: number): number => 1 / (s + (1 - s) / n);

export const limit = (s: number): number => 1 / s;

export function fitSerial(points: readonly Point[]): number {
  let sxy = 0;
  let sxx = 0;
  for (const { n, speedup: measured } of points) {
    const x = 1 - 1 / n;
    sxy += x * (1 / measured - 1 / n);
    sxx += x * x;
  }
  return sxx === 0 ? 0 : sxy / sxx;
}

export function processorsFor(s: number, target: number): number | undefined {
  if (target <= 1) return 1;
  if (target >= limit(s)) return undefined;
  // 1 / (s + (1 - s) / n) >= target  <=>  n >= (1 - s) / (1 / target - s)
  return Math.ceil((1 - s) / (1 / target - s) - 1e-9);
}
