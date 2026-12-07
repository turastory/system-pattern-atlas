/**
 * Service level indicators (SLIs) as good events among valid events, checked against a service
 * level objective (SLO), and the two ways to pick the window the SLO is judged over. The same
 * arithmetic as slo-rules.yml, without the server.
 *
 * - Availability: every request is valid; it is good unless it ends in a 5xx.
 * - Latency: every successful request is valid; it is good when it took at most the threshold,
 *   read from a histogram bucket whose upper bound is exactly that threshold.
 */

/** One SLI's events: good among valid. */
export interface Counts {
  readonly good: number;
  readonly valid: number;
}

/** good / valid, from 0 (nothing works) to 1 (nothing is broken); 1 with no valid events. */
export function ratio({ good, valid }: Counts): number {
  return valid === 0 ? 1 : good / valid;
}

/** Whether the SLI reached the objective, such as 0.999 for 99.9%. */
export function meets(counts: Counts, objective: number): boolean {
  return ratio(counts) >= objective;
}

export function add(a: Counts, b: Counts): Counts {
  return { good: a.good + b.good, valid: a.valid + b.valid };
}

/** Availability from request counts by status code ("200", "502"...). */
export function availability(requests: Readonly<Record<string, number>>): Counts {
  let good = 0;
  let valid = 0;
  for (const [code, count] of Object.entries(requests)) {
    valid += count;
    if (!code.startsWith("5")) good += count;
  }
  return { good, valid };
}

/** One cumulative histogram bucket: how many requests took at most `le` seconds. */
export interface Bucket {
  readonly le: number;
  readonly count: number;
}

/**
 * Latency SLI from cumulative buckets (+Inf last): the bucket at exactly `threshold` holds the
 * good events. Like the Prometheus query, it needs a bucket boundary at the threshold.
 */
export function latency(buckets: readonly Bucket[], threshold: number): Counts {
  const at = buckets.find((b) => b.le === threshold);
  if (!at) throw new Error(`no bucket at le=${threshold}`);
  return { good: at.count, valid: buckets.at(-1)?.count ?? 0 };
}

/** The days from `from` to `to`, both included, added up. */
function span(days: readonly Counts[], from: number, to: number): Counts {
  return days.slice(Math.max(0, from), to + 1).reduce(add, { good: 0, valid: 0 });
}

/** A rolling window: the `length` days that end with day `day` (0-based). */
export function rolling(days: readonly Counts[], day: number, length: number): Counts {
  return span(days, day - length + 1, day);
}

/** A calendar window so far: from the first day of `day`'s period of `length` days to `day`. */
export function calendarToDate(days: readonly Counts[], day: number, length: number): Counts {
  return span(days, day - (day % length), day);
}
