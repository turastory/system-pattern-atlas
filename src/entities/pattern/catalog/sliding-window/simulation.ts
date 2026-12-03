import {
  FixedWindow,
  SlidingWindowCounter,
  SlidingWindowLog,
  SubWindowCounter,
  type RateLimiter,
  type WindowConfig,
} from "@/snippets/sliding-window/slidingWindow";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): one client, a fixed window and a sliding window
 * log side by side, each allowing 10 requests per 1 s.
 * - Start: the client sends 2 requests/s; both let everything through.
 * - Event: from 1.75 s to 2.25 s it bursts at 40/s across the 2 s window boundary (20 requests).
 * - Notice: the fixed window's shaded window restarts at the boundary and lets 18 of the 20
 *   through, 19 within one second; the log's shaded last second slides along and never holds
 *   more than 10.
 */

/**
 * Sliding window simulation: one client sends requests on a schedule; each request is offered to
 * the four limiters from the TypeScript example at once, so a scene can compare their decisions.
 *
 * Model rules (one tick is 10 ms):
 * - Requests arrive evenly at the schedule's rate. A rejected request gets 429 and is not retried.
 * - Every limiter allows `limit` requests per `windowMs`; the sub-window counter splits the window
 *   into `subWindows` counters.
 */

export const TICK_MS = 10;

export const ALGORITHMS = ["fixed", "log", "counter", "sub"] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

/** The client sends `rps` requests/s from `fromMs` until the next segment. */
export interface Segment {
  readonly fromMs: number;
  readonly rps: number;
}

export interface SimulationParams {
  readonly window: WindowConfig;
  readonly subWindows: number;
  readonly schedule: readonly Segment[];
}

export interface Arrival {
  readonly id: number;
  readonly at: number;
  readonly allowed: { readonly [A in Algorithm]: boolean };
}

export function rateAt(schedule: readonly Segment[], ms: number): number {
  let rps = 0;
  for (const segment of schedule) if (segment.fromMs <= ms) rps = segment.rps;
  return rps;
}

export class SlidingWindowSimulation {
  now = 0;
  readonly arrivals: Arrival[] = [];
  readonly fixed: FixedWindow;
  readonly log: SlidingWindowLog;
  readonly counter: SlidingWindowCounter;
  readonly sub: SubWindowCounter;
  private readonly limiters: { readonly [A in Algorithm]: RateLimiter };
  private arrivalDebt = 0;

  constructor(readonly params: SimulationParams) {
    this.fixed = new FixedWindow(params.window);
    this.log = new SlidingWindowLog(params.window);
    this.counter = new SlidingWindowCounter(params.window);
    this.sub = new SubWindowCounter({ ...params.window, subWindows: params.subWindows });
    this.limiters = { fixed: this.fixed, log: this.log, counter: this.counter, sub: this.sub };
  }

  /** What `algorithm` compares with the limit now, before another request. */
  count(algorithm: Algorithm): number {
    return this.limiters[algorithm].count(this.now);
  }

  /** Requests `algorithm` let through in (now - spanMs, now]. */
  passedWithin(algorithm: Algorithm, spanMs: number): number {
    return this.arrivals.filter((a) => a.allowed[algorithm] && a.at > this.now - spanMs).length;
  }

  /** Most requests `algorithm` let through within any one window so far. */
  peak(algorithm: Algorithm): number {
    const { windowMs } = this.params.window;
    const passed = this.arrivals.filter((a) => a.allowed[algorithm]).map((a) => a.at);
    let best = 0;
    let from = 0;
    passed.forEach((at, index) => {
      while ((passed[from] ?? at) <= at - windowMs) from += 1;
      best = Math.max(best, index - from + 1);
    });
    return best;
  }

  /** Requests that arrived in [fromMs, toMs), and how many `algorithm` let through. */
  tally(algorithm: Algorithm, fromMs: number, toMs: number): { sent: number; allowed: number } {
    const inSpan = this.arrivals.filter((a) => a.at >= fromMs && a.at < toMs);
    return { sent: inSpan.length, allowed: inSpan.filter((a) => a.allowed[algorithm]).length };
  }

  /** Moves the clock forward by whole ticks. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick();
  }

  private tick(): void {
    this.now += TICK_MS;
    this.arrivalDebt += (rateAt(this.params.schedule, this.now) * TICK_MS) / 1000;
    while (this.arrivalDebt >= 1 - 1e-9) {
      this.arrivalDebt -= 1;
      this.arrive();
    }
  }

  private arrive(): void {
    const decide = (algorithm: Algorithm) => this.limiters[algorithm].tryAcquire(this.now).allowed;
    this.arrivals.push({
      id: this.arrivals.length + 1,
      at: this.now,
      allowed: {
        fixed: decide("fixed"),
        log: decide("log"),
        counter: decide("counter"),
        sub: decide("sub"),
      },
    });
  }
}

export const WINDOW = { limit: 10, windowMs: 1000 } as const satisfies WindowConfig;
export const SUB_WINDOWS = 10;

/** 40/s for 0.5 s across the 2 s window boundary, between stretches of 2/s. */
export const BURST = { fromMs: 1750, toMs: 2250, rps: 40 } as const;
export const BURST_SCHEDULE: readonly Segment[] = [
  { fromMs: 0, rps: 2 },
  { fromMs: BURST.fromMs, rps: BURST.rps },
  { fromMs: BURST.toMs, rps: 2 },
];

/**
 * Ten requests bunched at the end of the first window (50/s from 0.8 s), then 20/s for the whole
 * next window: the case the counter's even-spread assumption gets wrong.
 */
export const EDGE = { fromMs: 800, toMs: 1000 } as const;
export const EDGE_SCHEDULE: readonly Segment[] = [
  { fromMs: 0, rps: 0 },
  { fromMs: EDGE.fromMs, rps: 50 },
  { fromMs: EDGE.toMs, rps: 20 },
  { fromMs: 2000, rps: 2 },
];

export const THUMBNAIL_SCENARIO = {
  base: { window: WINDOW, subWindows: SUB_WINDOWS, schedule: BURST_SCHEDULE },
  /** The run plays to 3 s, then holds its last frame. */
  runMs: 3_000,
  periodMs: 4_500,
  /** Shown when motion is reduced: just after the burst crossed the 2 s boundary. */
  stillAtMs: 2_300,
} as const satisfies { base: SimulationParams; runMs: number; periodMs: number; stillAtMs: number };

/** Replays `params` up to `ms` in 50 ms steps. */
export function replay(params: SimulationParams, ms: number): SlidingWindowSimulation {
  const simulation = new SlidingWindowSimulation(params);
  const step = 50;
  while (simulation.now + step <= ms) simulation.advance(step);
  return simulation;
}
