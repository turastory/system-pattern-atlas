/**
 * RED per route from two readings of the counters a service exposes, the arithmetic behind
 * rate(), the 5xx ratio and histogram_quantile() in red-rules.yml without the server.
 *
 * - requests: http_requests_total by route and status code (cumulative counts).
 * - buckets: http_request_duration_seconds_bucket by route (cumulative counts per upper bound le).
 *
 * Take a reading, wait, take another; the differences are what happened in between. Rate is
 * requests per second, Errors the share answered 5xx, Duration the 50th and 99th percentiles.
 * Counter resets (a restart in between) are not handled here; Prometheus's rate() handles them.
 * The recorded red-method runs check this file against Prometheus 3.8.0's answers.
 */

/** One cumulative bucket: how many requests took at most `le` seconds. */
export interface Bucket {
  readonly le: number;
  readonly count: number;
}

/** One reading of every route's counters. */
export interface Reading {
  /** Seconds since any fixed point. */
  readonly at: number;
  /** route, then status code ("200", "500"...), to the cumulative request count. */
  readonly requests: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** route to its cumulative buckets, +Inf last. */
  readonly buckets: Readonly<Record<string, readonly Bucket[]>>;
}

export interface Red {
  /** Requests per second. */
  readonly rate: number;
  /** Share of requests answered 5xx, 0 to 1. */
  readonly errorRatio: number;
  /** Seconds, NaN when nothing was observed. */
  readonly p50: number;
  readonly p99: number;
}

/** A 5xx is the server's failure; a 4xx is the caller's and stays out of the ratio. */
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
      // In the +Inf bucket the answer is the largest finite upper bound.
      if (le === Infinity) return buckets[i - 1]?.le ?? NaN;
      if (count === below) return le;
      return lower + (le - lower) * ((rank - below) / (count - below));
    }
    lower = le;
    below = count;
  }
  return NaN;
}

/** RED of every route between two readings. */
export function red(before: Reading, after: Reading): Record<string, Red> {
  const seconds = after.at - before.at;
  const out: Record<string, Red> = {};
  for (const [route, codes] of Object.entries(after.requests)) {
    let total = 0;
    let errors = 0;
    for (const [code, count] of Object.entries(codes)) {
      const delta = count - (before.requests[route]?.[code] ?? 0);
      total += delta;
      if (isError(code)) errors += delta;
    }
    const was = before.buckets[route] ?? [];
    const delta = (after.buckets[route] ?? []).map(({ le, count }) => ({
      le,
      count: count - (was.find((b) => b.le === le)?.count ?? 0),
    }));
    out[route] = {
      rate: total / seconds,
      errorRatio: total === 0 ? 0 : errors / total,
      p50: histogramQuantile(0.5, delta),
      p99: histogramQuantile(0.99, delta),
    };
  }
  return out;
}
