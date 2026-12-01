import { createRng } from "@/shared/sim/rng";
import {
  RatioRetryBudget,
  TokenRetryThrottle,
  type RatioBudgetConfig,
  type RetryBudget,
  type TokenThrottleConfig,
} from "@/snippets/retry-budget/budget";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: one client sends 100 calls/s with maxAttempts 3 and gRPC retryThrottling
 *   (maxTokens 100, tokenRatio 0.1, as in service-config.json); the token bar is full.
 * - Event: from 1 s to 3 s every attempt fails.
 * - Notice: the bar falls below half within 0.3 s and retries turn from "allowed" to
 *   "suppressed", so the backend gets about 1 attempt per call instead of 3. Failed first
 *   attempts keep taking tokens down to 0. After 3 s each success adds 0.1, so the bar needs
 *   about 5 s of healthy traffic before retries are allowed again.
 */

/**
 * Retry budget simulation: one client process calls one backend through a retry loop with a
 * budget from the TypeScript example (`TokenRetryThrottle` or `RatioRetryBudget`), so the stage
 * shows what that code does.
 * Model rules (one tick is 100 ms):
 * - Calls start at `callsPerSecond`, spread evenly over ticks.
 * - Every attempt fails with probability `failureRate`, independently, and the result is known
 *   in the same tick. The backend has no capacity limit: this model is about how many attempts
 *   the budget lets out, not about overload (the retry storm entry models that).
 * - A failed attempt asks the budget; an allowed retry goes out on the next tick (no backoff).
 * - A call ends when an attempt succeeds, attempts run out (maxAttempts), or the budget refuses
 *   a retry ("suppressed").
 */

export const TICK_MS = 100;
/** Width of one chart bucket. */
export const BUCKET_MS = 500;

export type BudgetKind = "none" | "grpc" | "ratio";

export interface SimulationParams {
  readonly budget: BudgetKind;
  /** gRPC retryThrottling, used when budget is "grpc". */
  readonly retryThrottling: TokenThrottleConfig;
  /** Finagle RetryBudget, used when budget is "ratio". */
  readonly retryBudget: RatioBudgetConfig;
  /** retryPolicy `maxAttempts`: attempts per call, the first included. */
  readonly maxAttempts: number;
  readonly callsPerSecond: number;
}

/** The config field each parameter maps to, for labels. */
export const CONFIG_NAMES = {
  maxTokens: "maxTokens",
  tokenRatio: "tokenRatio",
  maxAttempts: "maxAttempts",
  ttlMs: "ttl",
  minRetriesPerSec: "minRetriesPerSec",
  percentCanRetry: "percentCanRetry",
} as const;

export interface Bucket {
  readonly start: number;
  calls: number;
  /** Attempts sent to the backend, first attempts and retries. */
  attempts: number;
  /** Retries the budget let out. */
  retriesAllowed: number;
  /** Retries the policy wanted (attempts were left) but the budget refused. */
  retriesSuppressed: number;
  callsSucceeded: number;
  callsFailed: number;
  /** Budget level at the end of the bucket: tokens for "grpc", retries available for "ratio". */
  level: number;
}

export type Counters = Omit<Bucket, "start" | "level">;

/** A call waiting to retry on the next tick. */
interface PendingRetry {
  readonly attempt: number;
}

export class RetryBudgetSimulation {
  now = 0;
  readonly buckets: Bucket[] = [];
  readonly counters: Counters = {
    calls: 0,
    attempts: 0,
    retriesAllowed: 0,
    retriesSuppressed: 0,
    callsSucceeded: 0,
    callsFailed: 0,
  };
  readonly budget: RetryBudget | null;
  /** Share of attempts that fail now; an operator or scenario changes it. */
  failureRate = 0;
  private pending: PendingRetry[] = [];
  private callCredit = 0;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    this.budget =
      params.budget === "grpc"
        ? new TokenRetryThrottle(params.retryThrottling)
        : params.budget === "ratio"
          ? new RatioRetryBudget(params.retryBudget, () => this.now)
          : null;
  }

  /**
   * Budget gauge for the stage. "grpc": tokens, maxTokens and the half-way line where retries
   * stop. "ratio": retries available now, with no fixed maximum.
   */
  get level(): { value: number; max: number | null; threshold: number } | null {
    if (this.budget instanceof TokenRetryThrottle)
      return {
        value: this.budget.tokens,
        max: this.budget.maxTokens,
        threshold: this.budget.threshold,
      };
    if (this.budget instanceof RatioRetryBudget)
      return { value: this.budget.retriesAvailable, max: null, threshold: 0 };
    return null;
  }

  /** Calls waiting to retry on the next tick. */
  get retriesWaiting(): number {
    return this.pending.length;
  }

  /** Runs every tick whose start is before now + ms. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now < end - 1e-9) {
      this.tick();
      this.now += TICK_MS;
    }
  }

  /** Attempts per call over [from, to): 1 means no retries reached the backend. */
  amplification(from = 0, to = Number.POSITIVE_INFINITY): number {
    const sum = this.totals(from, to);
    return sum.calls === 0 ? 0 : sum.attempts / sum.calls;
  }

  /** Share of finished calls that succeeded over [from, to), or -1 when none finished. */
  successRate(from = 0, to = Number.POSITIVE_INFINITY): number {
    const sum = this.totals(from, to);
    const done = sum.callsSucceeded + sum.callsFailed;
    return done === 0 ? -1 : sum.callsSucceeded / done;
  }

  totals(from = 0, to = Number.POSITIVE_INFINITY): Counters {
    const sum: Counters = {
      calls: 0,
      attempts: 0,
      retriesAllowed: 0,
      retriesSuppressed: 0,
      callsSucceeded: 0,
      callsFailed: 0,
    };
    for (const bucket of this.buckets) {
      if (bucket.start < from || bucket.start >= to) continue;
      for (const key of Object.keys(sum) as (keyof Counters)[]) sum[key] += bucket[key];
    }
    return sum;
  }

  private tick(): void {
    const bucket = this.bucket();
    const retries = this.pending;
    this.pending = [];
    for (const retry of retries) this.attempt(retry.attempt, bucket);
    this.callCredit += (this.params.callsPerSecond * TICK_MS) / 1000;
    while (this.callCredit >= 1 - 1e-9) {
      this.callCredit -= 1;
      this.count(bucket, "calls");
      this.budget?.onCall();
      this.attempt(1, bucket);
    }
    bucket.level = this.level?.value ?? 0;
  }

  private attempt(attempt: number, bucket: Bucket): void {
    this.count(bucket, "attempts");
    if (attempt > 1) this.count(bucket, "retriesAllowed");
    if (this.random() >= this.failureRate) {
      this.budget?.onSuccess();
      this.count(bucket, "callsSucceeded");
      return;
    }
    const attemptsLeft = attempt < this.params.maxAttempts;
    const allowed = this.budget ? this.budget.onFailure(attemptsLeft) : attemptsLeft;
    if (allowed) {
      this.pending.push({ attempt: attempt + 1 });
      return;
    }
    if (attemptsLeft) this.count(bucket, "retriesSuppressed");
    this.count(bucket, "callsFailed");
  }

  private count(bucket: Bucket, key: keyof Counters): void {
    bucket[key] += 1;
    this.counters[key] += 1;
  }

  private bucket(): Bucket {
    const index = Math.floor(this.now / BUCKET_MS);
    while (this.buckets.length <= index)
      this.buckets.push({
        start: this.buckets.length * BUCKET_MS,
        calls: 0,
        attempts: 0,
        retriesAllowed: 0,
        retriesSuppressed: 0,
        callsSucceeded: 0,
        callsFailed: 0,
        level: 0,
      });
    return this.buckets[index] as Bucket;
  }
}

/** retryThrottling and retryPolicy.maxAttempts from service-config.json. */
export const SERVICE_CONFIG = {
  retryThrottling: { maxTokens: 100, tokenRatio: 0.1 },
  maxAttempts: 3,
} as const;

/** Finagle's RetryBudget() defaults: 10 s ttl, 10 retries/s reserve, 20% of calls. */
export const FINAGLE_DEFAULT: RatioBudgetConfig = {
  ttlMs: 10_000,
  minRetriesPerSec: 10,
  percentCanRetry: 0.2,
};

export const DEFAULT_PARAMS: SimulationParams = {
  budget: "grpc",
  retryThrottling: SERVICE_CONFIG.retryThrottling,
  retryBudget: FINAGLE_DEFAULT,
  maxAttempts: SERVICE_CONFIG.maxAttempts,
  callsPerSecond: 100,
};

/** The scenario the catalog thumbnail replays: every attempt fails from 1 s to 3 s. */
export const THUMBNAIL_SCENARIO = {
  params: DEFAULT_PARAMS,
  periodMs: 10_000,
  /** Shown when motion is reduced: mid-outage, the bar empty and retries suppressed. */
  stillAtMs: 2_000,
  failureRateAt: (ms: number): number => (ms >= 1000 && ms < 3000 ? 1 : 0),
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  failureRateAt: (ms: number) => number;
};

/** Runs `params` with the failure rate `failureRateAt(now)` set before every tick, up to `ms`. */
export function replay(
  params: SimulationParams,
  failureRateAt: (ms: number) => number,
  ms: number,
  seed = 1,
): RetryBudgetSimulation {
  const simulation = new RetryBudgetSimulation(params, seed);
  while (simulation.now < ms - 1e-9) {
    simulation.failureRate = failureRateAt(simulation.now);
    simulation.advance(TICK_MS);
  }
  return simulation;
}

/** Replays the thumbnail scenario from the start up to `ms`. */
export function replayThumbnail(ms: number): RetryBudgetSimulation {
  return replay(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.failureRateAt, ms);
}
