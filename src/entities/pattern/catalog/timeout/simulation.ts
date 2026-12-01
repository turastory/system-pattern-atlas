import { createRng } from "@/shared/sim/rng";
import {
  CONFIG_NAMES,
  percentile,
  TimedRequest,
  type Attempt,
  type ResultKind,
  type TimeoutConfig,
} from "@/snippets/timeout/timeouts";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a client with 10 workers sends 10 requests/s through the envoy.yaml budget
 *   (connect_timeout 250 ms, per_try_timeout 300 ms, timeout 800 ms, num_retries 2). Replies take
 *   ~60 ms, and per_try_timeout sits near their p99.9.
 * - Event: from 2 s to 5.5 s the service stops answering.
 * - Notice: each request tries, times out at 300 ms, retries, and is cut at 800 ms with 504.
 *   Workers stay below the limit and the service answers again right after the outage.
 */

/**
 * Timeout simulation: a client with a fixed number of workers sends requests at a steady rate
 * to a service. Every request runs through TimedRequest from the TypeScript example, which
 * applies Envoy's rules, so the stage shows exactly what that code does.
 * Simplifications: every attempt opens a new connection (no pooled connections), connecting
 * normally takes 2 to 10 ms, and a normal reply takes a log-normal time (sigma 0.5) around
 * `medianLatencyMs`. A busy client rejects a new request when all workers are taken.
 */

export { CONFIG_NAMES };

export interface SimulationParams {
  readonly config: TimeoutConfig;
  readonly requestsPerSecond: number;
  /** Requests the client can have in flight at once (threads, connections). */
  readonly workers: number;
  /** Median reply time of a healthy attempt, measured from the connection. */
  readonly medianLatencyMs: number;
}

/** What goes wrong at the service, as shares of attempts (0..1). */
export interface Fault {
  /** The service accepts the connection but never answers. */
  readonly hangRate: number;
  /** The connection never completes (e.g. packets to the host are dropped). */
  readonly connectFailRate: number;
}

export const HEALTHY: Fault = { hangRate: 0, connectFailRate: 0 };

/** When this attempt's connection and reply would arrive if no timer cut it. */
interface AttemptPlan {
  readonly number: number;
  readonly connectAt: number;
  /** Reply time measured from the connection; Infinity when the service hangs. */
  readonly replyAfterMs: number;
}

export interface InFlight {
  readonly id: number;
  readonly request: TimedRequest;
  plan: AttemptPlan;
}

export type Outcome = ResultKind | "rejected";

export interface Finished {
  readonly id: number;
  readonly startedAt: number;
  readonly endedAt: number;
  readonly outcome: Outcome;
  /** 200, Envoy's 503/504, or null when the client rejected the request itself. */
  readonly status: 200 | 503 | 504 | null;
  readonly attempts: number;
  /** The attempts as Envoy ran them, for drawing; empty when the client rejected the request. */
  readonly log: readonly Attempt[];
}

export type Counters = Record<Outcome, number> & { retries: number };

const LATENCY_SIGMA = 0.5;
/** Finished requests kept for drawing; older ones have left the stage. */
const RECENT_MS = 2000;

export class TimeoutSimulation {
  now = 0;
  readonly inFlight: InFlight[] = [];
  readonly recent: Finished[] = [];
  readonly counters: Counters = {
    success: 0,
    "connect-failure": 0,
    "per-try-timeout": 0,
    timeout: 0,
    rejected: 0,
    retries: 0,
  };
  /**
   * Reply times the service would take for every attempt that reached it and did not hang,
   * whether or not a timer cut the attempt. This is the distribution to pick a timeout from.
   */
  readonly serviceLatencies: number[] = [];
  /** Highest number of busy workers seen. */
  peakBusy = 0;
  private nextArrivalAt = 0;
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
  }

  get busyWorkers(): number {
    return this.inFlight.length;
  }

  /** Percentile of serviceLatencies, e.g. 99.9 for p99.9. */
  latencyPercentile(p: number): number {
    return percentile(this.serviceLatencies, p);
  }

  /** Moves the clock forward by `ms`, handling arrivals, replies and timers in time order. */
  advance(ms: number, fault: Fault = HEALTHY): void {
    const end = this.now + ms;
    const interval = 1000 / this.params.requestsPerSecond;
    for (;;) {
      const next = this.nextEvent();
      // Requests already in flight go first at the same moment, so they can free a worker.
      if (next && next.at <= end && next.at <= this.nextArrivalAt) {
        this.now = next.at;
        this.handle(next.item, fault);
        continue;
      }
      if (this.nextArrivalAt > end) break;
      this.now = this.nextArrivalAt;
      this.arrive(fault);
      this.nextArrivalAt += interval;
    }
    this.now = end;
    while ((this.recent[0]?.endedAt ?? Infinity) < end - RECENT_MS) this.recent.shift();
  }

  private nextEvent(): { at: number; item: InFlight } | null {
    let best: { at: number; item: InFlight } | null = null;
    for (const item of this.inFlight) {
      const at = Math.min(item.request.nextTimerAt, transportAt(item));
      if (!best || at < best.at) best = { at, item };
    }
    return best;
  }

  private arrive(fault: Fault): void {
    const id = this.nextId++;
    if (this.inFlight.length >= this.params.workers) {
      this.record({
        id,
        startedAt: this.now,
        endedAt: this.now,
        outcome: "rejected",
        status: null,
        attempts: 0,
        log: [],
      });
      return;
    }
    const request = new TimedRequest(this.params.config, this.now, this.random);
    this.inFlight.push({ id, request, plan: this.planAttempt(1, this.now, fault) });
    this.peakBusy = Math.max(this.peakBusy, this.inFlight.length);
  }

  private handle(item: InFlight, fault: Fault): void {
    const { request, plan } = item;
    if (request.nextTimerAt <= transportAt(item)) {
      request.fireTimers(this.now);
    } else if (request.phase === "connecting") {
      request.connected(plan.number, this.now);
    } else {
      request.responded(plan.number, this.now);
    }
    if (request.attempt.number !== plan.number) {
      this.counters.retries += request.attempt.number - plan.number;
      item.plan = this.planAttempt(request.attempt.number, request.attempt.startedAt, fault);
    }
    const { result } = request;
    if (!result) return;
    this.inFlight.splice(this.inFlight.indexOf(item), 1);
    this.record({
      id: item.id,
      startedAt: request.startedAt,
      endedAt: result.at,
      outcome: result.kind,
      status: result.status,
      attempts: request.attempts.length,
      log: request.attempts,
    });
  }

  private planAttempt(number: number, startedAt: number, fault: Fault): AttemptPlan {
    const connectFails = this.random() < fault.connectFailRate;
    const hangs = this.random() < fault.hangRate;
    const connectMs = 2 + Math.floor(this.random() * 9);
    const replyAfterMs = hangs ? Infinity : Math.round(this.logNormal());
    if (!connectFails && !hangs) this.serviceLatencies.push(replyAfterMs);
    return {
      number,
      connectAt: connectFails ? Infinity : startedAt + connectMs,
      replyAfterMs,
    };
  }

  /** Log-normal reply time around the median (Box-Muller). */
  private logNormal(): number {
    const u1 = 1 - this.random();
    const u2 = this.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return this.params.medianLatencyMs * Math.exp(LATENCY_SIGMA * z);
  }

  private record(finished: Finished): void {
    this.recent.push(finished);
    this.counters[finished.outcome] += 1;
  }
}

/** When the current attempt's connection or reply arrives, if nothing cuts it first. */
function transportAt({ request, plan }: InFlight): number {
  if (request.attempt.number !== plan.number) return Infinity;
  if (request.phase === "connecting") return plan.connectAt;
  if (request.phase === "waiting") return (request.attempt.connectedAt ?? 0) + plan.replyAfterMs;
  return Infinity;
}

/** The scenario the catalog thumbnail replays: healthy, the service hangs from 2 s to 5.5 s, recovery. */
export const THUMBNAIL_SCENARIO = {
  params: {
    config: {
      connectTimeoutMs: 250,
      timeoutMs: 800,
      perTryTimeoutMs: 300,
      numRetries: 2,
      baseIntervalMs: 25,
      maxIntervalMs: 250,
    },
    requestsPerSecond: 10,
    workers: 10,
    medianLatencyMs: 60,
  },
  periodMs: 8_000,
  /** Shown when motion is reduced: mid-outage, attempts timing out and retrying. */
  stillAtMs: 4_000,
  faultAt: (ms: number): Fault =>
    ms >= 2000 && ms < 5500 ? { hangRate: 1, connectFailRate: 0 } : HEALTHY,
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  faultAt: (ms: number) => Fault;
};

/** Replays the thumbnail scenario from the start up to `ms`, in 50 ms steps. */
export function replayThumbnail(ms: number): TimeoutSimulation {
  const simulation = new TimeoutSimulation(THUMBNAIL_SCENARIO.params);
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.faultAt(simulation.now));
  }
  return simulation;
}
