import { createRng } from "@/shared/sim/rng";
import {
  CircuitBreaker,
  type CircuitBreakerConfig,
} from "@/snippets/circuit-breaker/circuitBreaker";
import {
  CONFIG_NAMES,
  decideRetry,
  type FailureKind,
  type RetryConfig,
  type StopReason,
} from "@/snippets/retry/retry";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a client sends 10 GET requests/s with maxAttempts 3, waitDuration 100ms and a 1 s
 *   timeout for the whole call. Every attempt succeeds.
 * - Event: from 2 s to 5 s, half of all attempts fail with 503.
 * - Notice: failed attempts come back as a second or third attempt, so almost every request
 *   still succeeds (about 7 in 8 by arithmetic), while the service receives about 1.75
 *   attempts per request. After 5 s the extra attempts stop.
 */

/**
 * Retry simulation: a client sends requests at a steady rate to one service. Every failed
 * attempt goes through decideRetry from the TypeScript example, so the stage shows what that
 * code does. Optionally each attempt passes a circuit breaker first (the circuit breaker
 * entry's CircuitBreaker), the order Resilience4j uses by default: Retry ( CircuitBreaker ( call ) ).
 * Simplifications: time moves in 10 ms steps; a healthy reply takes 30 to 80 ms; a 503 comes
 * back after 10 ms and the service did not apply the request; a timed-out attempt was applied by
 * the service, only its reply was too late (after perTryTimeoutMs).
 */

export { CONFIG_NAMES };

export const STEP_MS = 10;

export interface SimulationParams {
  readonly config: RetryConfig;
  /** The HTTP client's timeout for one attempt (e.g. a read timeout). */
  readonly perTryTimeoutMs: number;
  readonly requestsPerSecond: number;
  /** Share of requests that are POSTs without an idempotency key (0..1). */
  readonly postShare: number;
  /** Unsafe: retry POSTs as if they were idempotent, to show what that does. */
  readonly retryPosts: boolean;
  /** Resilience4j-style circuit breaker around each attempt, or null for none. */
  readonly breaker: CircuitBreakerConfig | null;
}

/** What goes wrong at the service, as shares of attempts (0..1). */
export interface Fault {
  /** Fast 503: the request was not applied. */
  readonly unavailableRate: number;
  /** The reply comes after perTryTimeoutMs: the request was applied. */
  readonly timeoutRate: number;
}

export const HEALTHY: Fault = { unavailableRate: 0, timeoutRate: 0 };

export type Method = "GET" | "POST";
export type AttemptOutcome = "success" | Exclude<FailureKind, "client-error">;

export interface InFlight {
  readonly id: number;
  readonly method: Method;
  readonly startedAt: number;
  /** 1 for the first attempt. */
  attempt: number;
  phase: "attempt" | "wait";
  /** When the current attempt answers, or the wait ends. */
  phaseEndsAt: number;
  /** How the current attempt will end. */
  outcome: AttemptOutcome;
  /** Times the service applied this request (more than 1 on a POST is a duplicate). */
  applied: number;
}

export interface Finished {
  readonly id: number;
  readonly method: Method;
  readonly startedAt: number;
  readonly endedAt: number;
  readonly result: "success" | StopReason;
  readonly attempts: number;
}

export interface AttemptRecord {
  readonly requestId: number;
  readonly attempt: number;
  readonly at: number;
  readonly outcome: AttemptOutcome;
}

export interface Counters {
  requests: number;
  success: number;
  failed: number;
  /** Attempts sent to the service (not those the breaker rejected). */
  attempts: number;
  retries: number;
  /** POSTs the service applied more than once (a repeated GET has no extra effect). */
  duplicates: number;
  /** Attempts the circuit breaker rejected without calling. */
  rejectedByBreaker: number;
  stops: Record<StopReason, number>;
}

/** Finished requests and attempts kept for drawing. */
const RECENT_MS = 2000;

export class RetrySimulation {
  now = 0;
  readonly inFlight: InFlight[] = [];
  readonly recent: Finished[] = [];
  readonly recentAttempts: AttemptRecord[] = [];
  readonly counters: Counters = {
    requests: 0,
    success: 0,
    failed: 0,
    attempts: 0,
    retries: 0,
    duplicates: 0,
    rejectedByBreaker: 0,
    stops: {
      "not-retryable": 0,
      "not-idempotent": 0,
      "breaker-open": 0,
      "attempts-exhausted": 0,
      "budget-exhausted": 0,
    },
  };
  readonly breaker: CircuitBreaker | null;
  private nextArrivalAt = 0;
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    this.breaker = params.breaker ? new CircuitBreaker(params.breaker, () => this.now) : null;
  }

  /** Attempts the service received per request so far; 1 means no retries. */
  get attemptsPerRequest(): number {
    return this.counters.requests === 0 ? 0 : this.counters.attempts / this.counters.requests;
  }

  /** Attempts the service received in the last `windowMs`. */
  attemptsInLast(windowMs: number): number {
    return this.recentAttempts.filter(
      (a) => a.at > this.now - windowMs && a.outcome !== "breaker-open",
    ).length;
  }

  /** Moves the clock forward by `ms` in 10 ms steps. */
  advance(ms: number, fault: Fault = HEALTHY): void {
    const end = this.now + ms;
    while (this.now + STEP_MS <= end) {
      this.now += STEP_MS;
      this.step(fault);
    }
    while ((this.recent[0]?.endedAt ?? Infinity) < this.now - RECENT_MS) this.recent.shift();
    while ((this.recentAttempts[0]?.at ?? Infinity) < this.now - RECENT_MS)
      this.recentAttempts.shift();
  }

  private step(fault: Fault): void {
    const interval = 1000 / this.params.requestsPerSecond;
    while (this.nextArrivalAt < this.now) {
      this.arrive(fault);
      this.nextArrivalAt += interval;
    }
    for (const item of [...this.inFlight]) {
      if (this.now >= this.deadline(item)) {
        this.finish(item, "budget-exhausted");
      } else if (item.phaseEndsAt <= this.now) {
        if (item.phase === "wait") this.startAttempt(item, fault);
        else this.attemptEnded(item);
      }
    }
  }

  private deadline(item: InFlight): number {
    const { timeoutMs } = this.params.config;
    return timeoutMs > 0 ? item.startedAt + timeoutMs : Infinity;
  }

  private arrive(fault: Fault): void {
    const method: Method = this.random() < this.params.postShare ? "POST" : "GET";
    const item: InFlight = {
      id: this.nextId++,
      method,
      startedAt: this.now,
      attempt: 0,
      phase: "attempt",
      phaseEndsAt: this.now,
      outcome: "success",
      applied: 0,
    };
    this.counters.requests += 1;
    this.inFlight.push(item);
    this.startAttempt(item, fault);
  }

  private startAttempt(item: InFlight, fault: Fault): void {
    item.attempt += 1;
    item.phase = "attempt";
    if (this.breaker && !this.breaker.tryAcquirePermission()) {
      this.counters.rejectedByBreaker += 1;
      item.outcome = "breaker-open";
      item.phaseEndsAt = this.now;
      this.attemptEnded(item);
      return;
    }
    this.counters.attempts += 1;
    if (item.attempt > 1) this.counters.retries += 1;
    const roll = this.random();
    const latency = 30 + STEP_MS * Math.floor(this.random() * 6);
    if (roll < fault.unavailableRate) {
      item.outcome = "unavailable";
      item.phaseEndsAt = this.now + STEP_MS;
    } else if (roll < fault.unavailableRate + fault.timeoutRate) {
      item.outcome = "timeout";
      item.phaseEndsAt = this.now + this.params.perTryTimeoutMs;
      item.applied += 1;
    } else {
      item.outcome = "success";
      item.phaseEndsAt = this.now + Math.min(latency, this.params.perTryTimeoutMs);
      item.applied += 1;
    }
  }

  private attemptEnded(item: InFlight): void {
    const { outcome } = item;
    this.recentAttempts.push({ requestId: item.id, attempt: item.attempt, at: this.now, outcome });
    if (outcome === "success") {
      this.breaker?.onSuccess();
      this.finish(item, "success");
      return;
    }
    if (outcome !== "breaker-open") this.breaker?.onError();
    const decision = decideRetry(
      {
        failure: outcome,
        attempts: item.attempt,
        elapsedMs: this.now - item.startedAt,
        idempotent: item.method === "GET" || this.params.retryPosts,
      },
      this.params.config,
    );
    if (!decision.retry) {
      this.finish(item, decision.reason);
      return;
    }
    item.phase = "wait";
    item.phaseEndsAt = this.now + decision.delayMs;
  }

  private finish(item: InFlight, result: Finished["result"]): void {
    this.inFlight.splice(this.inFlight.indexOf(item), 1);
    if (item.applied > 1 && item.method === "POST") this.counters.duplicates += 1;
    if (result === "success") this.counters.success += 1;
    else {
      this.counters.failed += 1;
      this.counters.stops[result] += 1;
    }
    this.recent.push({
      id: item.id,
      method: item.method,
      startedAt: item.startedAt,
      endedAt: this.now,
      result,
      attempts: item.attempt,
    });
  }
}

/** The scenario the catalog thumbnail replays: healthy, half of attempts get 503 from 2 s to 5 s. */
export const THUMBNAIL_SCENARIO = {
  params: {
    config: { maxAttempts: 3, waitDurationMs: 100, timeoutMs: 1000 },
    perTryTimeoutMs: 300,
    requestsPerSecond: 10,
    postShare: 0,
    retryPosts: false,
    breaker: null,
  },
  periodMs: 8_000,
  /** Shown when motion is reduced: mid-fault, retries in flight. */
  stillAtMs: 3_500,
  faultAt: (ms: number): Fault =>
    ms >= 2000 && ms < 5000 ? { unavailableRate: 0.5, timeoutRate: 0 } : HEALTHY,
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  faultAt: (ms: number) => Fault;
};

/** Replays the thumbnail scenario from the start up to `ms`, in 50 ms steps. */
export function replayThumbnail(ms: number): RetrySimulation {
  const simulation = new RetrySimulation(THUMBNAIL_SCENARIO.params);
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.faultAt(simulation.now));
  }
  return simulation;
}
