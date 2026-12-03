import {
  CallNotPermittedError,
  CircuitBreaker,
  type CircuitBreakerConfig,
} from "@/snippets/circuit-breaker/circuitBreaker";
import { findHandler, TimeoutError, type FallbackHandler } from "@/snippets/fallback/fallback";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: an order page asks the shipping service for a delivery estimate every 200 ms, with a
 *   600 ms timeout, a circuit breaker and a fixed fallback text.
 * - Event: from 0.8 s the shipping service stops answering.
 * - Notice: the first slow calls wait 600 ms and then get the fixed text (tall amber bars); once
 *   the breaker opens, calls get the fixed text at once (short amber bars). No call shows an
 *   error.
 */

/**
 * Fallback simulation: one caller asks a primary dependency (the shipping service) for a
 * value. On an error, the handlers from the TypeScript example (`findHandler`) decide whether
 * the caller returns a fixed value, asks the supply database directly, or passes the error on.
 * Model rules (one tick is 10 ms):
 * - A call starts every `intervalMs`. A healthy primary answers after `primaryMs`; a failing one
 *   errors after `errorMs`; a hanging one never answers, so the call fails with TimeoutError at
 *   `timeoutMs`.
 * - With a breaker (the circuit breaker entry's example), a call the breaker rejects fails at
 *   once with CallNotPermittedError; timeouts and errors count as failures.
 * - The database answers after `databaseMs`. Other users (fulfillment) send it
 *   `backgroundPerSec` queries. When the queries sent to it in the last second exceed
 *   `databaseCapacityPerSec`, it is overloaded and every query to it fails until the load falls.
 * - `failover` sends every call to the primary and the database at once and uses the primary's
 *   answer when there is one.
 * Numbers this model produces are about the model, not about any real system.
 */

export const TICK_MS = 10;

export type PrimaryMode = "healthy" | "error" | "hang";
export type Fallback = "none" | "fixed" | "database";
export type CallOutcome = "primary" | "fixed" | "database" | "error";

export interface SimulationParams {
  readonly fallback: Fallback;
  readonly breaker: CircuitBreakerConfig | null;
  /** Query the database on every call too, not only on failure. */
  readonly failover: boolean;
  readonly intervalMs: number;
  readonly timeoutMs: number;
  readonly primaryMs: number;
  readonly errorMs: number;
  readonly databaseMs: number;
  readonly databaseCapacityPerSec: number;
  readonly backgroundPerSec: number;
  /** The primary's mode from `fromMs` on; healthy before. */
  readonly outage: { readonly mode: PrimaryMode; readonly fromMs: number };
}

export class ServiceUnavailableError extends Error {
  constructor() {
    super("shipping service unavailable");
    this.name = "ServiceUnavailableError";
  }
}

export interface Call {
  readonly id: number;
  readonly startAt: number;
  /** When the primary answers or fails; null while it hangs. */
  primaryEndAt: number | null;
  primaryFailed: boolean;
  /** Rejected by the breaker without reaching the primary. */
  rejected: boolean;
  /** When a database query for this call went out, or null. */
  databaseAt: number | null;
  databaseFailed: boolean;
  /** The primary failed and the caller now waits for the database's answer. */
  waitingOnDatabase: boolean;
  doneAt: number | null;
  outcome: CallOutcome | null;
}

export interface Query {
  readonly at: number;
  readonly from: "call" | "background";
  readonly failed: boolean;
}

/** The handlers the caller uses: every outage error falls back the same way. */
const handlers = (fallback: Fallback): FallbackHandler<CallOutcome>[] =>
  fallback === "none"
    ? []
    : [TimeoutError, CallNotPermittedError, ServiceUnavailableError].map((on) => ({
        on,
        recover: () => fallback,
      }));

export class FallbackSimulation {
  now = 0;
  readonly calls: Call[] = [];
  readonly queries: Query[] = [];
  readonly breaker: CircuitBreaker | null;
  private readonly handlers: FallbackHandler<CallOutcome>[];
  private backgroundCredit = 0;

  constructor(readonly params: SimulationParams) {
    this.breaker = params.breaker ? new CircuitBreaker(params.breaker, () => this.now) : null;
    this.handlers = handlers(params.fallback);
  }

  /** Runs every tick whose start is before now + ms. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now < end - 1e-9) {
      this.tick();
      this.now += TICK_MS;
    }
  }

  primaryMode(at = this.now): PrimaryMode {
    return at >= this.params.outage.fromMs ? this.params.outage.mode : "healthy";
  }

  /** Queries sent to the database in the last second, and whether that is above capacity. */
  databaseLoad(at = this.now): { readonly perSec: number; readonly overloaded: boolean } {
    const perSec = this.queries.filter((query) => query.at > at - 1000 && query.at <= at).length;
    return { perSec, overloaded: perSec > this.params.databaseCapacityPerSec };
  }

  /** Calls by outcome, and failed background queries. */
  counts(): Record<CallOutcome, number> & { readonly backgroundFailed: number } {
    const done = this.calls.filter((call) => call.outcome !== null);
    const count = (outcome: CallOutcome) => done.filter((call) => call.outcome === outcome).length;
    return {
      primary: count("primary"),
      fixed: count("fixed"),
      database: count("database"),
      error: count("error"),
      backgroundFailed: this.queries.filter((query) => query.from === "background" && query.failed)
        .length,
    };
  }

  /** The slowest finished call so far, in ms. */
  maxLatency(): number {
    return Math.max(
      0,
      ...this.calls.filter((call) => call.doneAt !== null).map((c) => (c.doneAt ?? 0) - c.startAt),
    );
  }

  private tick(): void {
    const { params } = this;
    for (const call of this.calls) this.settle(call);
    this.backgroundCredit += (params.backgroundPerSec * TICK_MS) / 1000;
    while (this.backgroundCredit >= 1 - 1e-9) {
      this.backgroundCredit -= 1;
      this.query("background");
    }
    if (this.now >= this.calls.length * params.intervalMs) this.start();
  }

  private start(): void {
    const { params } = this;
    const call: Call = {
      id: this.calls.length,
      startAt: this.now,
      primaryEndAt: null,
      primaryFailed: false,
      rejected: false,
      databaseAt: null,
      databaseFailed: false,
      waitingOnDatabase: false,
      doneAt: null,
      outcome: null,
    };
    this.calls.push(call);
    if (params.failover) this.askDatabase(call);
    if (this.breaker && !this.breaker.tryAcquirePermission()) {
      call.rejected = true;
      call.primaryFailed = true;
      call.primaryEndAt = this.now;
      this.fail(call, new CallNotPermittedError(this.breaker.getState()));
      return;
    }
    const mode = this.primaryMode();
    if (mode === "healthy") call.primaryEndAt = this.now + params.primaryMs;
    if (mode === "error") {
      call.primaryEndAt = this.now + params.errorMs;
      call.primaryFailed = true;
    }
  }

  /** Finishes the primary attempt when its time comes, then the call. */
  private settle(call: Call): void {
    if (call.outcome !== null) return;
    if (call.waitingOnDatabase) {
      this.finishDatabase(call);
      return;
    }
    const { params } = this;
    if (
      !call.rejected &&
      call.primaryEndAt === null &&
      this.now >= call.startAt + params.timeoutMs
    ) {
      call.primaryEndAt = this.now;
      call.primaryFailed = true;
      this.breaker?.onError();
      this.fail(call, new TimeoutError(params.timeoutMs));
      return;
    }
    if (call.rejected || call.primaryEndAt === null || this.now < call.primaryEndAt) return;
    if (!call.primaryFailed) {
      this.breaker?.onSuccess();
      this.finish(call, "primary");
      return;
    }
    this.breaker?.onError();
    this.fail(call, new ServiceUnavailableError());
  }

  /** The primary failed with `error`: the handlers decide what the caller gets. */
  private fail(call: Call, error: Error): void {
    const handler = findHandler(error, this.handlers);
    const recovered = handler ? handler.recover(error) : "error";
    if (recovered !== "database") {
      this.finish(call, recovered);
      return;
    }
    if (call.databaseAt === null) this.askDatabase(call);
    call.waitingOnDatabase = true;
    this.finishDatabase(call);
  }

  private askDatabase(call: Call): void {
    call.databaseAt = this.now;
    call.databaseFailed = this.query("call");
  }

  /** A call waiting on the database ends when the database answers or fails. */
  private finishDatabase(call: Call): void {
    if (call.databaseAt === null || call.outcome !== null) return;
    if (this.now < call.databaseAt + this.params.databaseMs) return;
    this.finish(call, call.databaseFailed ? "error" : "database");
  }

  /** Sends a query to the database; returns whether it failed. */
  private query(from: Query["from"]): boolean {
    const { perSec } = this.databaseLoad();
    const failed = perSec + 1 > this.params.databaseCapacityPerSec;
    this.queries.push({ at: this.now, from, failed });
    return failed;
  }

  private finish(call: Call, outcome: CallOutcome): void {
    call.outcome = outcome;
    call.doneAt = this.now;
  }
}

export const BREAKER: CircuitBreakerConfig = {
  failureRateThreshold: 50,
  slidingWindowSize: 4,
  minimumNumberOfCalls: 4,
  waitDurationInOpenStateMs: 2000,
  permittedNumberOfCallsInHalfOpenState: 2,
};

/** The setting every scene starts from: a fixed fallback, no breaker, no outage. */
export const BASE_PARAMS: SimulationParams = {
  fallback: "fixed",
  breaker: null,
  failover: false,
  intervalMs: 200,
  timeoutMs: 600,
  primaryMs: 60,
  errorMs: 30,
  databaseMs: 80,
  databaseCapacityPerSec: 6,
  backgroundPerSec: 3,
  outage: { mode: "healthy", fromMs: 0 },
};

export const THUMBNAIL_SCENARIO = {
  params: { ...BASE_PARAMS, breaker: BREAKER, outage: { mode: "hang", fromMs: 800 } },
  /** Model time shown; the card plays it slower than real time. */
  runMs: 3200,
  /** Shown when motion is reduced: the breaker open, calls getting the fixed text at once. */
  stillAtMs: 2400,
} as const satisfies { params: SimulationParams; runMs: number; stillAtMs: number };

/** Runs `params` from the start up to `ms`. */
export function replay(params: SimulationParams, ms: number): FallbackSimulation {
  const simulation = new FallbackSimulation(params);
  simulation.advance(Math.floor(ms / TICK_MS) * TICK_MS);
  return simulation;
}
