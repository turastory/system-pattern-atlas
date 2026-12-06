/**
 * Reading latency as percentiles rather than a mean.
 *
 * - `percentile` is the nearest-rank percentile of raw samples, the definition the recorded runs
 *   use.
 * - `histogramQuantile` estimates a quantile from cumulative bucket counts the way Prometheus
 *   `histogram_quantile` does: find the bucket the rank falls in and interpolate linearly inside
 *   it, so the error is at most that bucket's width.
 * - Percentiles of several instances combine only through their bucket counts
 *   (`mergeBuckets`), never by averaging each instance's percentile.
 */

/** Arithmetic mean. */
export function mean(values: readonly number[]): number {
  if (values.length === 0) throw new Error("no samples");
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Nearest-rank percentile: the smallest sample with at least q of all samples at or below it. */
export function percentile(values: readonly number[], q: number): number {
  if (values.length === 0) throw new Error("no samples");
  if (q <= 0 || q > 1) throw new Error("q must be in (0, 1]");
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(q * sorted.length) - 1;
  return sorted[Math.min(Math.max(rank, 0), sorted.length - 1)]!;
}

/**
 * Fewest samples for which the q-th percentile is not simply the largest sample. Below it a
 * single slow request decides the value: p99 needs at least 100 samples, p99.9 at least 1,000.
 */
export function samplesBeyondMax(q: number): number {
  return Math.ceil(1 / (1 - q) - 1e-9);
}

/** Cumulative bucket counts, as a Prometheus classic histogram stores them (`le` upper bounds). */
export interface Buckets {
  /** Upper bounds in increasing order; the last is Infinity (`+Inf`). */
  readonly le: readonly number[];
  /** Observations at or below each bound. */
  readonly counts: readonly number[];
}

/** Prometheus client_golang DefBuckets in seconds, plus +Inf. */
export const DEFAULT_LE = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, Infinity];

/** Counts samples into cumulative buckets. */
export function toBuckets(values: readonly number[], le: readonly number[] = DEFAULT_LE): Buckets {
  return { le, counts: le.map((bound) => values.filter((value) => value <= bound).length) };
}

/** Adds the bucket counts of instances that share the same bounds. */
export function mergeBuckets(parts: readonly Buckets[]): Buckets {
  const first = parts[0];
  if (!first) throw new Error("nothing to merge");
  for (const part of parts)
    if (part.le.join() !== first.le.join()) throw new Error("bucket bounds differ");
  return {
    le: first.le,
    counts: first.le.map((_, index) => parts.reduce((sum, part) => sum + part.counts[index]!, 0)),
  };
}

/**
 * The q-quantile estimated from cumulative buckets, like Prometheus `histogram_quantile`: linear
 * interpolation inside the bucket the rank falls in. The first bucket starts at 0; a rank in the
 * +Inf bucket returns the highest finite bound.
 */
export function histogramQuantile(q: number, buckets: Buckets): number {
  const total = buckets.counts.at(-1) ?? 0;
  if (total === 0) return Number.NaN;
  const rank = q * total;
  let lower = 0;
  let below = 0;
  for (let index = 0; index < buckets.le.length; index += 1) {
    const upper = buckets.le[index]!;
    const count = buckets.counts[index]!;
    if (count >= rank) {
      if (upper === Infinity) return lower;
      return lower + ((upper - lower) * (rank - below)) / (count - below);
    }
    lower = upper;
    below = count;
  }
  return lower;
}

/**
 * Share of requests that call `n` backends in parallel and wait for all of them, and so take
 * longer than the backends' q-th percentile at least once: 1 - q^n for independent calls.
 */
export function shareOverBackendPercentile(n: number, q = 0.99): number {
  return 1 - q ** n;
}
