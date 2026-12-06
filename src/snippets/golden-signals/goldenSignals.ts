/**
 * The four golden signals from two readings of the counters a service exposes (signals.go), the
 * arithmetic behind golden-rules.yml without the server.
 *
 * - requests: http_requests_total by status code (cumulative counts).
 * - buckets: http_request_duration_seconds_bucket by outcome, "ok" or "error" (cumulative counts
 *   per upper bound le).
 * - busySeconds and poolSize: worker_pool_busy_seconds_total and worker_pool_size.
 *
 * Take a reading, wait, take another; the differences are what happened in between. Latency is
 * reported separately for successful and failed requests, because fast failures pull a single
 * latency figure down. Counter resets are not handled here; Prometheus's rate() handles them.
 */

/** One cumulative bucket: how many requests took at most `le` seconds. */
export interface Bucket {
  readonly le: number;
  readonly count: number;
}

export interface Reading {
  /** Seconds since any fixed point. */
  readonly at: number;
  /** Status code ("200", "500"...) to the cumulative request count. */
  readonly requests: Readonly<Record<string, number>>;
  /** Cumulative buckets of successful and of failed requests, +Inf last. */
  readonly buckets: { readonly ok: readonly Bucket[]; readonly error: readonly Bucket[] };
  /** http_request_duration_seconds_sum by outcome: total seconds spent. */
  readonly durationSum: { readonly ok: number; readonly error: number };
  readonly busySeconds: number;
  readonly poolSize: number;
}

export interface GoldenSignals {
  /** 99th percentile of successful requests, seconds; NaN when none. */
  readonly latencyOk: number;
  /** 99th percentile of failed requests, seconds; NaN when none. */
  readonly latencyError: number;
  /** Mean of all requests together, seconds: the single figure fast failures pull down. */
  readonly latencyMeanAll: number;
  /** Mean of successful requests, seconds. */
  readonly latencyMeanOk: number;
  /** Requests per second. */
  readonly traffic: number;
  /** Share of requests answered 5xx, 0 to 1. */
  readonly errorRatio: number;
  /** Share of worker time in use, 0 to 1 (a little over 1 while work waits). */
  readonly saturation: number;
}

/** A 5xx is the server's failure. */
export const isError = (code: string): boolean => code.startsWith("5");

/** histogram_quantile() on cumulative buckets: linear inside the bucket the rank falls in. */
export function histogramQuantile(phi: number, buckets: readonly Bucket[]): number {
  const total = buckets.at(-1)?.count ?? 0;
  if (total === 0) return NaN;
  const rank = phi * total;
  let lower = 0;
  let below = 0;
  for (const [i, { le, count }] of buckets.entries()) {
    if (count >= rank) {
      if (le === Infinity) return buckets[i - 1]?.le ?? NaN;
      if (count === below) return le;
      return lower + (le - lower) * ((rank - below) / (count - below));
    }
    lower = le;
    below = count;
  }
  return NaN;
}

const minus = (a: readonly Bucket[], b: readonly Bucket[]): Bucket[] =>
  a.map((bucket, i) => ({ le: bucket.le, count: bucket.count - (b[i]?.count ?? 0) }));

export function goldenSignals(before: Reading, after: Reading): GoldenSignals {
  const seconds = after.at - before.at;
  const observed = (side: "ok" | "error") =>
    (after.buckets[side].at(-1)?.count ?? 0) - (before.buckets[side].at(-1)?.count ?? 0);
  const spent = (side: "ok" | "error") => after.durationSum[side] - before.durationSum[side];
  const n = observed("ok") + observed("error");
  let total = 0;
  let errors = 0;
  for (const [code, count] of Object.entries(after.requests)) {
    const delta = count - (before.requests[code] ?? 0);
    total += delta;
    if (isError(code)) errors += delta;
  }
  return {
    latencyOk: histogramQuantile(0.99, minus(after.buckets.ok, before.buckets.ok)),
    latencyError: histogramQuantile(0.99, minus(after.buckets.error, before.buckets.error)),
    latencyMeanAll: n === 0 ? NaN : (spent("ok") + spent("error")) / n,
    latencyMeanOk: observed("ok") === 0 ? NaN : spent("ok") / observed("ok"),
    traffic: total / seconds,
    errorRatio: total === 0 ? 0 : errors / total,
    saturation: (after.busySeconds - before.busySeconds) / seconds / after.poolSize,
  };
}

export type Signal = keyof GoldenSignals;

/** The alert thresholds of golden-rules.yml. */
export const THRESHOLDS: Readonly<Partial<Record<Signal, number>>> = {
  latencyOk: 0.1,
  errorRatio: 0.01,
  traffic: 150,
  saturation: 0.8,
};

/** The signals over their threshold. */
export function overThreshold(signals: GoldenSignals): Signal[] {
  return (Object.keys(THRESHOLDS) as Signal[]).filter(
    (signal) => signals[signal] > (THRESHOLDS[signal] ?? Infinity),
  );
}
