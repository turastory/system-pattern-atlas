import {
  CircuitBreaker,
  type CircuitBreakerConfig,
  type CircuitState,
} from "@/snippets/circuit-breaker/circuitBreaker";
import { createRng } from "@/shared/sim/rng";

/**
 * Circuit breaker simulation: a client sends calls at a steady rate to a service whose
 * failure rate the reader controls. Every call goes through the breaker from the TypeScript
 * example, so the stage shows exactly what that code does.
 */

export type CallOutcome = "success" | "failure" | "rejected";

export interface Call {
  readonly id: number;
  readonly at: number;
  readonly outcome: CallOutcome;
}

export interface Transition {
  readonly at: number;
  readonly to: CircuitState;
}

/** Calls per one-second bucket, for the chart. */
export interface SecondBucket {
  readonly reached: number;
  readonly failed: number;
  readonly rejected: number;
}

export interface SimulationParams {
  readonly config: CircuitBreakerConfig;
  readonly callsPerSecond: number;
}

export const BUCKET_COUNT = 30;
/** Calls kept for drawing packets; older ones have left the stage. */
const RECENT_CALL_MS = 1500;

export class CircuitBreakerSimulation {
  now = 0;
  readonly breaker: CircuitBreaker;
  readonly calls: Call[] = [];
  readonly transitions: Transition[] = [];
  readonly buckets: SecondBucket[] = [];
  private nextCallAt = 0;
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    private readonly params: SimulationParams,
    seed = 1,
  ) {
    this.breaker = new CircuitBreaker(params.config, () => this.now);
    this.random = createRng(seed);
  }

  /** Moves the clock forward, sending calls that fail with probability `failureRate` (0..1). */
  advance(ms: number, failureRate: number): void {
    const end = this.now + ms;
    const interval = 1000 / this.params.callsPerSecond;
    while (this.nextCallAt <= end) {
      this.now = this.nextCallAt;
      this.send(failureRate);
      this.nextCallAt += interval;
    }
    this.now = end;
    const cutoff = this.now - RECENT_CALL_MS;
    while (this.calls.length > 0 && (this.calls[0]?.at ?? 0) < cutoff) this.calls.shift();
  }

  private send(failureRate: number): void {
    let outcome: CallOutcome = "rejected";
    if (this.breaker.tryAcquirePermission()) {
      // Asking for permission can move OPEN to HALF_OPEN; the result can move it again.
      this.noteState();
      const failed = this.random() < failureRate;
      if (failed) this.breaker.onError();
      else this.breaker.onSuccess();
      outcome = failed ? "failure" : "success";
    }
    this.noteState();
    this.calls.push({ id: this.nextId, at: this.now, outcome });
    this.nextId += 1;
    this.countInBucket(outcome);
  }

  private noteState(): void {
    const state = this.breaker.getState();
    if (state !== (this.transitions.at(-1)?.to ?? "CLOSED"))
      this.transitions.push({ at: this.now, to: state });
  }

  private countInBucket(outcome: CallOutcome): void {
    const second = Math.floor(this.now / 1000);
    while (this.buckets.length <= second) this.buckets.push({ reached: 0, failed: 0, rejected: 0 });
    const bucket = this.buckets[second];
    if (!bucket) return;
    this.buckets[second] = {
      reached: bucket.reached + (outcome === "rejected" ? 0 : 1),
      failed: bucket.failed + (outcome === "failure" ? 1 : 0),
      rejected: bucket.rejected + (outcome === "rejected" ? 1 : 0),
    };
  }

  /** The last BUCKET_COUNT whole seconds, oldest first, padded with empty seconds. */
  recentBuckets(): readonly SecondBucket[] {
    const recent = this.buckets.slice(-BUCKET_COUNT);
    const empty = { reached: 0, failed: 0, rejected: 0 };
    return [...Array.from({ length: BUCKET_COUNT - recent.length }, () => empty), ...recent];
  }
}

/** The scenario the catalog thumbnail replays: healthy, an outage from 2 s to 5.9 s, recovery. */
export const THUMBNAIL_SCENARIO = {
  params: {
    config: {
      failureRateThreshold: 50,
      slidingWindowSize: 6,
      minimumNumberOfCalls: 6,
      waitDurationInOpenStateMs: 1500,
      permittedNumberOfCallsInHalfOpenState: 2,
    },
    callsPerSecond: 4,
  },
  periodMs: 10_000,
  /** Shown when motion is reduced: the breaker is open and calls are rejected. */
  stillAtMs: 4_200,
  failureRateAt: (ms: number) => (ms >= 2000 && ms < 5900 ? 1 : 0),
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  failureRateAt: (ms: number) => number;
};

/** Replays the thumbnail scenario from the start up to `ms`, in 50 ms steps. */
export function replayThumbnail(ms: number): CircuitBreakerSimulation {
  const simulation = new CircuitBreakerSimulation(THUMBNAIL_SCENARIO.params);
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.failureRateAt(simulation.now));
  }
  return simulation;
}
