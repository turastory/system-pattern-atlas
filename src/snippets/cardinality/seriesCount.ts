/**
 * How many time series a metric creates, before it is deployed.
 *
 * Prometheus stores one series per unique combination of label values. A counter with labels
 * route (3 values) and status (2 values) is at most 3 x 2 = 6 series; add user_id with 10,000
 * values and it can reach 60,000. A classic histogram multiplies again: every label set gets one
 * series per bucket (including le="+Inf") plus _sum and _count. A native histogram is one series
 * per label set, whatever its buckets.
 *
 * The recorded cardinality runs on this page compare these counts with what Prometheus 3.8.0
 * stored.
 */

/** Upper bound on series: the product of each label's number of distinct values. */
export function seriesCount(distinctValuesPerLabel: readonly number[]): number {
  return distinctValuesPerLabel.reduce((product, values) => product * values, 1);
}

export type MetricKind = "counter" | "gauge" | "classic-histogram" | "native-histogram" | "summary";

/**
 * Series per label set for one metric kind. `buckets` is the number of finite bucket boundaries
 * of a classic histogram (client_golang's DefBuckets has 11); `quantiles` the summary's
 * configured quantiles.
 */
export function seriesPerLabelSet(kind: MetricKind, buckets = 0, quantiles = 0): number {
  if (kind === "classic-histogram") return buckets + 1 + 2;
  if (kind === "summary") return quantiles + 2;
  return 1;
}

/** Series a metric creates: label sets times series per label set. */
export function metricSeries(
  labelSets: number,
  kind: MetricKind,
  buckets = 0,
  quantiles = 0,
): number {
  return labelSets * seriesPerLabelSet(kind, buckets, quantiles);
}

/**
 * Whether a scrape of `samples` passes `sample_limit`. Prometheus fails the whole scrape when
 * there are more samples than the limit after metric relabelling; 0 means no limit.
 */
export function passesSampleLimit(samples: number, sampleLimit: number): boolean {
  return sampleLimit === 0 || samples <= sampleLimit;
}
