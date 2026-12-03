import { arrivalTimes, type Schedule } from "@/entities/pattern/catalog/token-bucket/simulation";
import {
  Gcra,
  LeakyBucketMeter,
  LeakyBucketQueue,
  NginxLimitReq,
  type NginxConfig,
} from "@/snippets/leaky-bucket/leakyBucket";
import { TokenBucket } from "@/snippets/token-bucket/tokenBucket";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): one client, a leaky bucket used as a queue with
 * rate 5/s and burst 5 (nginx limit_req rate=5r/s burst=5).
 * - Start: the client sends 2 requests/s; each goes straight through.
 * - Event: at 1 s it sends 10 requests in 0.09 s.
 * - Notice: 5 wait in the bucket and leave one every 200 ms, 4 are rejected, and the output
 *   stays evenly spaced while the input came all at once.
 */

/**
 * Leaky bucket simulation: one client's requests on a fixed schedule meet one limiter from the
 * TypeScript example. Every decision is made up front, so a scene can be drawn at any time.
 *
 * Model rules:
 * - Requests arrive at the times the schedule lists (token-bucket's Schedule). A rejected request
 *   is not retried.
 * - Every algorithm takes `rate` and `burst` with nginx's meaning; "token" is a token bucket with
 *   burst + 1 tokens refilled at `rate`, for comparison.
 */

export type { Schedule };

export const ALGORITHMS = ["queue", "meter", "gcra", "token", "nginx"] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

export interface SimulationParams extends NginxConfig {
  readonly algorithm: Algorithm;
  readonly schedule: Schedule;
}

export interface Arrival {
  readonly id: number;
  readonly at: number;
  readonly allowed: boolean;
  /** When an allowed request goes ahead. */
  readonly startAt: number;
}

interface Limiter {
  offer(nowMs: number): { allowed: boolean; waitMs: number };
  /** The level drawn on the stage at `nowMs`. */
  level(nowMs: number): number;
}

function limiter(params: SimulationParams): Limiter {
  const config = { rate: params.rate, burst: params.burst };
  switch (params.algorithm) {
    case "queue": {
      const queue = new LeakyBucketQueue(config);
      return { offer: (t) => queue.offer(t), level: (t) => queue.waiting(t) };
    }
    case "meter": {
      const meter = new LeakyBucketMeter(config);
      return { offer: (t) => meter.offer(t), level: (t) => meter.levelAt(t) };
    }
    case "gcra": {
      const gcra = new Gcra(config);
      return {
        offer: (t) => gcra.offer(t),
        level: (t) => Math.max(0, (gcra.theoreticalArrival() ?? t) - t) / (1000 / params.rate),
      };
    }
    case "token": {
      const bucket = new TokenBucket({ rateLimit: params.rate, burstLimit: params.burst + 1 }, 0);
      return {
        offer: (t) => {
          const { allowed } = bucket.tryTake(t);
          return { allowed, waitMs: 0 };
        },
        level: (t) => bucket.tokens(t),
      };
    }
    case "nginx": {
      const nginx = new NginxLimitReq(params);
      return {
        offer: (t) => {
          const { status, delayMs } = nginx.offer(t);
          return { allowed: status !== "reject", waitMs: delayMs };
        },
        level: (t) => nginx.excessAt(t),
      };
    }
  }
}

export class LeakyBucketRun {
  readonly arrivals: readonly Arrival[];
  private readonly times: readonly number[];

  constructor(readonly params: SimulationParams) {
    const decide = limiter(params);
    this.times = arrivalTimes(params.schedule);
    this.arrivals = this.times.map((at, index) => {
      const { allowed, waitMs } = decide.offer(at);
      return { id: index + 1, at, allowed, startAt: at + (allowed ? waitMs : 0) };
    });
  }

  /** The limiter's level at `ms`: requests waiting (queue), counter (meter, gcra, nginx), tokens. */
  levelAt(ms: number): number {
    const replay = limiter(this.params);
    for (const at of this.times) {
      if (at > ms) break;
      replay.offer(at);
    }
    return replay.level(ms);
  }

  arrived(ms: number): Arrival[] {
    return this.arrivals.filter((a) => a.at <= ms);
  }

  waiting(ms: number): Arrival[] {
    return this.arrivals.filter((a) => a.allowed && a.at <= ms && a.startAt > ms);
  }

  /** Allowed requests that have gone ahead by `ms`. */
  startedBy(ms: number): Arrival[] {
    return this.arrivals.filter((a) => a.allowed && a.startAt <= ms);
  }

  tally(fromMs: number, toMs: number): { sent: number; allowed: number } {
    const inSpan = this.arrivals.filter((a) => a.at >= fromMs && a.at < toMs);
    return { sent: inSpan.length, allowed: inSpan.filter((a) => a.allowed).length };
  }

  maxWait(): number {
    return this.arrivals.reduce((max, a) => (a.allowed ? Math.max(max, a.startAt - a.at) : max), 0);
  }
}

/** 2/s, then 10 requests 10 ms apart at 1 s, then 2/s again from 2.6 s. */
export const BURST_SCHEDULE: Schedule = {
  segments: [
    { fromMs: 0, toMs: 1000, rps: 2 },
    { fromMs: 2600, toMs: 4000, rps: 2 },
  ],
  bursts: [{ atMs: 1000, count: 10, gapMs: 10 }],
};

/** nginx limit_req rate=5r/s burst=5, as in nginx.conf. */
export const LIMIT = { rate: 5, burst: 5 } as const;

export const THUMBNAIL_SCENARIO = {
  base: { algorithm: "queue", ...LIMIT, schedule: BURST_SCHEDULE },
  periodMs: 5_000,
  /** Shown when motion is reduced: the queue half drained. */
  stillAtMs: 1_500,
} as const satisfies { base: SimulationParams; periodMs: number; stillAtMs: number };
