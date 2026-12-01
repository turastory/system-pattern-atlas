import {
  BUCKET_MS,
  type Bucket,
  type RetryBudgetSimulation,
} from "@/entities/pattern/catalog/retry-budget/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** Converts a per-bucket count to a per-second rate. */
export const perSecond = (count: number) => count * (1000 / BUCKET_MS);

/** Traffic over the last whole second (the two newest finished buckets), per second. */
export interface Rates {
  readonly calls: number;
  /** Attempts the backend received: first attempts and allowed retries. */
  readonly attempts: number;
  readonly retriesAllowed: number;
  readonly retriesSuppressed: number;
  /** Attempts that failed. */
  readonly failed: number;
  /** Calls that ended in failure. */
  readonly callsFailed: number;
  /** Attempts per call, or 0 with no calls. */
  readonly perCall: number;
}

export function recentRates(sim: RetryBudgetSimulation): Rates {
  const end = Math.floor(sim.now / BUCKET_MS) * BUCKET_MS;
  const from = Math.max(0, end - 1000);
  const sum = sim.totals(from, end);
  const scale = end - from > 0 ? 1000 / (end - from) : 0;
  const rate = (count: number) => Math.round(count * scale);
  return {
    calls: rate(sum.calls),
    attempts: rate(sum.attempts),
    retriesAllowed: rate(sum.retriesAllowed),
    retriesSuppressed: rate(sum.retriesSuppressed),
    failed: rate(sum.attempts - sum.callsSucceeded),
    callsFailed: rate(sum.callsFailed),
    perCall: sum.calls === 0 ? 0 : sum.attempts / sum.calls,
  };
}

/** The budget gauge: share filled, the share where retries stop, and its state tone. */
export interface Gauge {
  readonly value: number;
  readonly max: number;
  /** Share of the bar at or below which retries stop; null for the ratio budget. */
  readonly threshold: number | null;
  /** Retries are refused now. */
  readonly closed: boolean;
}

export function gauge(sim: RetryBudgetSimulation): Gauge | null {
  const level = sim.level;
  if (!level) return null;
  if (level.max !== null) {
    return {
      value: level.value,
      max: level.max,
      threshold: level.threshold / level.max,
      closed: level.value <= level.threshold + 1,
    };
  }
  // Ratio budget: the most it holds at a steady call rate is percentCanRetry of the calls in
  // the last ttl plus the reserve.
  const { ttlMs, minRetriesPerSec, percentCanRetry } = sim.params.retryBudget;
  const seconds = ttlMs / 1000;
  const max = Math.max(
    1,
    Math.round(sim.params.callsPerSecond * seconds * percentCanRetry + minRetriesPerSec * seconds),
  );
  return { value: level.value, max, threshold: null, closed: level.value < 1 };
}

/** Lanes on the stage, each with a rate and a tone. */
export function laneTones(rates: Rates): {
  readonly out: Tone;
  readonly back: Tone;
  readonly suppressed: Tone;
} {
  return {
    out:
      rates.attempts === 0
        ? "idle"
        : rates.retriesAllowed > 0 && rates.perCall > 1.2
          ? "block"
          : rates.retriesAllowed > 0
            ? "probe"
            : "on",
    back: rates.attempts === 0 ? "idle" : rates.failed > 0 ? "fail" : "on",
    suppressed: rates.retriesSuppressed > 0 ? "block" : "idle",
  };
}

/**
 * Dots moving along a lane: one per `perDot` per second, at most `maxDots`, all at the same
 * speed so a busier lane looks denser. `share` of them (from the front) take the second tone.
 */
export function laneDots(
  rate: number,
  now: number,
  perDot = 25,
  maxDots = 8,
): { readonly t: number; readonly index: number; readonly count: number }[] {
  const count = rate === 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: count }, (_, index) => ({
    t: (now / 900 + index / count) % 1,
    index,
    count,
  }));
}

/** The last `count` finished buckets, oldest first, padded at the start with nulls. */
export function recentBuckets(sim: RetryBudgetSimulation, count: number): (Bucket | null)[] {
  const finished = sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now + 1e-9);
  const values = finished.slice(-count);
  return [...Array.from({ length: count - values.length }, () => null), ...values];
}

/**
 * One chart column: first attempts (grey), allowed retries (blue) and, on top, retries the budget
 * refused (amber, never sent).
 */
export function bucketSegments(bucket: Bucket): { value: number; tone: Tone }[] {
  return [
    { value: perSecond(bucket.attempts - bucket.retriesAllowed), tone: "on" },
    { value: perSecond(bucket.retriesAllowed), tone: "probe" },
    { value: perSecond(bucket.retriesSuppressed), tone: "block" },
  ];
}

/** The share of attempts that failed in a bucket, as a band cell. */
export function failureCell(bucket: Bucket | null): { tone: Tone; strength?: number } | null {
  if (!bucket || bucket.attempts === 0) return null;
  const share = (bucket.attempts - bucket.callsSucceeded) / bucket.attempts;
  return share === 0 ? { tone: "on" } : { tone: "fail", strength: share };
}
