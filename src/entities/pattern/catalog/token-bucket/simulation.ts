import { refill, TokenBucket, type TokenBucketConfig } from "@/snippets/token-bucket/tokenBucket";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): one client, one bucket with rateLimit 5 and
 * burstLimit 10, as in api-gateway.yaml's usage plan.
 * - Start: the client sends 2 requests/s; the bucket stays full.
 * - Event: at 1.6 s it sends 15 requests in 0.14 s, then 8 requests/s from 2 s to 4.5 s.
 * - Notice: the burst spends the 10 saved tokens and 5 requests get 429; under 8/s the bucket
 *   lets one through every 200 ms and rejects the rest.
 */

/**
 * Token bucket simulation: a client's requests on a fixed schedule meet one bucket from the
 * TypeScript example. Every decision is made up front, so a scene can be drawn at any time.
 *
 * Model rules:
 * - Requests arrive at the times the schedule lists. A rejected request gets 429 and is not
 *   retried.
 * - `onEmpty: "reject"` calls tryTake; `"wait"` calls reserve, so a request with no token waits
 *   until its token is paid back and then goes ahead, unless that wait is over `maxWaitMs`.
 */

/** The client sends `rps` requests per second, evenly, from `fromMs` until `toMs`. */
export interface Segment {
  readonly fromMs: number;
  readonly toMs: number;
  readonly rps: number;
}

/** `count` requests starting at `atMs`, `gapMs` apart. */
export interface Burst {
  readonly atMs: number;
  readonly count: number;
  readonly gapMs: number;
}

export interface Schedule {
  readonly segments: readonly Segment[];
  readonly bursts: readonly Burst[];
}

export interface SimulationParams {
  readonly bucket: TokenBucketConfig;
  readonly onEmpty: "reject" | "wait";
  readonly maxWaitMs?: number;
  readonly schedule: Schedule;
}

export interface Arrival {
  readonly id: number;
  readonly at: number;
  readonly allowed: boolean;
  /** When an allowed request goes ahead: `at`, plus its wait in "wait" mode. */
  readonly startAt: number;
}

/** Arrival times, sorted. Segment requests come at fromMs + k / rps. */
export function arrivalTimes(schedule: Schedule): number[] {
  const times: number[] = [];
  for (const { fromMs, toMs, rps } of schedule.segments) {
    const gap = 1000 / rps;
    for (let k = 0; fromMs + k * gap < toMs; k += 1) times.push(Math.round(fromMs + k * gap));
  }
  for (const { atMs, count, gapMs } of schedule.bursts) {
    for (let k = 0; k < count; k += 1) times.push(atMs + k * gapMs);
  }
  return times.toSorted((a, b) => a - b);
}

/** The client's send rate at `ms`, counting a burst as count over its length. */
export function sendRateAt(schedule: Schedule, ms: number): number {
  for (const { atMs, count, gapMs } of schedule.bursts) {
    const length = Math.max(1, (count - 1) * gapMs);
    if (ms >= atMs && ms <= atMs + length) return Math.round((count * 1000) / length);
  }
  return schedule.segments.find((s) => ms >= s.fromMs && ms < s.toMs)?.rps ?? 0;
}

export class TokenBucketRun {
  readonly arrivals: readonly Arrival[];
  /** Bucket level right after each arrival, in arrival order. */
  private readonly levels: readonly number[];

  constructor(readonly params: SimulationParams) {
    const bucket = new TokenBucket(params.bucket, 0);
    const arrivals: Arrival[] = [];
    const levels: number[] = [];
    arrivalTimes(params.schedule).forEach((at, index) => {
      if (params.onEmpty === "reject") {
        const { allowed } = bucket.tryTake(at);
        arrivals.push({ id: index + 1, at, allowed, startAt: at });
      } else {
        const { ok, waitMs } = bucket.reserve(at, params.maxWaitMs);
        arrivals.push({ id: index + 1, at, allowed: ok, startAt: at + (ok ? waitMs : 0) });
      }
      levels.push(bucket.tokens(at));
    });
    this.arrivals = arrivals;
    this.levels = levels;
  }

  /** Tokens at `ms`: below zero while waiting requests are still being paid for. */
  tokensAt(ms: number): number {
    let index = -1;
    for (let i = 0; i < this.arrivals.length; i += 1) {
      if ((this.arrivals[i]?.at ?? Infinity) <= ms) index = i;
      else break;
    }
    const from = this.arrivals[index];
    if (!from) return refill(this.params.bucket, this.params.bucket.burstLimit, 0, ms);
    return refill(this.params.bucket, this.levels[index] ?? 0, from.at, ms);
  }

  /** Requests that have arrived by `ms`. */
  arrived(ms: number): Arrival[] {
    return this.arrivals.filter((a) => a.at <= ms);
  }

  /** Allowed requests still waiting for their token at `ms`. */
  waiting(ms: number): Arrival[] {
    return this.arrivals.filter((a) => a.allowed && a.at <= ms && a.startAt > ms);
  }

  /** Allowed and rejected requests among those that arrived in [fromMs, toMs). */
  tally(fromMs: number, toMs: number): { sent: number; allowed: number } {
    const inSpan = this.arrivals.filter((a) => a.at >= fromMs && a.at < toMs);
    return { sent: inSpan.length, allowed: inSpan.filter((a) => a.allowed).length };
  }

  /** Requests that went ahead in [fromMs, toMs). */
  started(fromMs: number, toMs: number): Arrival[] {
    return this.arrivals.filter((a) => a.allowed && a.startAt >= fromMs && a.startAt < toMs);
  }

  /** The longest wait of an allowed request that arrived by `ms`. */
  maxWait(ms = Infinity): number {
    return this.arrived(ms).reduce(
      (max, a) => (a.allowed ? Math.max(max, a.startAt - a.at) : max),
      0,
    );
  }
}

/** The usage plan in api-gateway.yaml. */
export const PLAN = { rateLimit: 5, burstLimit: 10 } as const satisfies TokenBucketConfig;

/** 2/s, a burst of 15 at 1.6 s, then 8/s from 2 s to 4.5 s. */
export const BURST_SCHEDULE: Schedule = {
  segments: [
    { fromMs: 0, toMs: 1600, rps: 2 },
    { fromMs: 2000, toMs: 4500, rps: 8 },
  ],
  bursts: [{ atMs: 1600, count: 15, gapMs: 10 }],
};

export const THUMBNAIL_SCENARIO = {
  base: { bucket: PLAN, onEmpty: "reject", schedule: BURST_SCHEDULE },
  periodMs: 6_000,
  /** Shown when motion is reduced: just after the burst. */
  stillAtMs: 2_200,
} as const satisfies { base: SimulationParams; periodMs: number; stillAtMs: number };
