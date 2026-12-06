/**
 * Reading counters and classic histograms the way Prometheus does, without the server.
 *
 * - counterIncrease: how much a counter went up across its samples. A drop is a counter reset
 *   (the process restarted and started again from 0), so the value after the drop counts as
 *   new increments. This is what rate() and increase() add up before they extrapolate to the
 *   ends of the range.
 * - histogramQuantile: histogram_quantile() on a classic histogram's cumulative buckets. It finds
 *   the bucket the quantile falls in and assumes observations are spread evenly inside it, so the
 *   answer can only be as good as the bucket boundaries.
 * - mergeBuckets: sum by (le), the step that makes histograms from several instances one
 *   histogram. Precomputed summary quantiles have no such step.
 *
 * The recorded metric-types runs check these functions against Prometheus 3.8.0's answers.
 */

/** One cumulative bucket: how many observations were at most `le`. */
export interface Bucket {
  readonly le: number;
  readonly count: number;
}

/** Increase across counter samples in time order, treating any drop as a reset to 0. */
export function counterIncrease(samples: readonly number[]): number {
  let total = 0;
  for (let i = 1; i < samples.length; i++) {
    const delta = samples[i]! - samples[i - 1]!;
    total += delta < 0 ? samples[i]! : delta;
  }
  return total;
}

/** Number of counter resets (drops) across the samples, like resets(). */
export function counterResets(samples: readonly number[]): number {
  let resets = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i]! < samples[i - 1]!) resets++;
  return resets;
}

/** sum by (le): adds the buckets of histograms that share the same boundaries. */
export function mergeBuckets(histograms: readonly (readonly Bucket[])[]): Bucket[] {
  const byLe = new Map<number, number>();
  for (const buckets of histograms)
    for (const { le, count } of buckets) byLe.set(le, (byLe.get(le) ?? 0) + count);
  return [...byLe.entries()]
    .map(([le, count]) => ({ le, count }))
    .sort((left, right) => left.le - right.le);
}

/**
 * histogram_quantile(phi, buckets) for a classic histogram. Buckets must include le = +Inf.
 * Inside the bucket the quantile falls in, the value is interpolated linearly; the lowest bucket
 * starts at 0; a quantile in the +Inf bucket returns the highest finite boundary.
 */
export function histogramQuantile(phi: number, buckets: readonly Bucket[]): number {
  const sorted = [...buckets].sort((left, right) => left.le - right.le);
  const last = sorted.at(-1);
  if (sorted.length < 2 || last === undefined || last.le !== Infinity) return NaN;
  if (phi < 0) return -Infinity;
  if (phi > 1) return Infinity;
  const total = last.count;
  if (total === 0) return NaN;
  const rank = phi * total;
  const index = sorted.findIndex((bucket) => bucket.count >= rank);
  if (index === sorted.length - 1) return sorted[sorted.length - 2]!.le;
  const upper = sorted[index]!;
  const lowerBound = index === 0 ? 0 : sorted[index - 1]!.le;
  const lowerCount = index === 0 ? 0 : sorted[index - 1]!.count;
  if (index === 0 && upper.le <= 0) return upper.le;
  return lowerBound + (upper.le - lowerBound) * ((rank - lowerCount) / (upper.count - lowerCount));
}

/** The true phi-quantile of raw observations: the value at rank ceil(phi * N). */
export function nearestRank(values: readonly number[], phi: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(phi * sorted.length) - 1)] ?? NaN;
}
