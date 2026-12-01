import { createRng } from "@/shared/sim/rng";
import { CONFIG_NAMES, SemaphoreCore, type BulkheadConfig } from "@/snippets/bulkhead/bulkhead";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two runs of the same service, side by side.
 * - Start: a service calls inventory and pricing, 20 calls/s each, ~50 ms per call, timeout 2 s.
 *   One run shares a pool of 20 permits; the other gives each dependency maxConcurrentCalls 10.
 * - Event: from 2 s to 5.5 s inventory stops answering in time; its calls hold a permit for 2 s.
 * - Notice: in the shared pool inventory takes every permit and pricing calls are rejected too.
 *   With a bulkhead per dependency only inventory's own calls are rejected; pricing never is.
 */

/**
 * Bulkhead simulation: one service calls two dependencies at a steady rate. Every call takes a
 * permit from SemaphoreCore in the TypeScript example (Resilience4j's semaphore Bulkhead rules),
 * either from one pool both dependencies share or from a pool per dependency.
 *
 * Model rules (one tick is 10 ms):
 * - A call holds its permit until the dependency answers or `timeoutMs` (the HTTP client's read
 *   timeout) passes, whichever is first. A healthy answer takes about `latencyMs` (75% to 125%).
 * - A call that finds the pool full waits up to maxWaitDuration in arrival order, then is
 *   rejected (BulkheadFullException). With maxWaitDuration 0 it is rejected at once.
 * - Rejected calls cost nothing; the service answers its own caller with a fallback or an error.
 */

export { CONFIG_NAMES };

export const TICK_MS = 10;
export const DEPENDENCIES = ["inventory", "pricing"] as const;
export type Dependency = (typeof DEPENDENCIES)[number];

export interface DependencyParams {
  readonly callsPerSecond: number;
  /** Median answer time when healthy. */
  readonly latencyMs: number;
}

export type Isolation = "shared" | "per-dependency";

export interface SimulationParams {
  readonly isolation: Isolation;
  /** The one pool both dependencies use when isolation is "shared". */
  readonly shared: BulkheadConfig;
  /** One pool per dependency when isolation is "per-dependency". */
  readonly perDependency: { readonly [D in Dependency]: BulkheadConfig };
  /** The HTTP client's read timeout: the longest a call holds its permit. */
  readonly timeoutMs: number;
  readonly dependencies: { readonly [D in Dependency]: DependencyParams };
}

/** A dependency that answers slowly while the fault lasts. */
export interface Fault {
  readonly slow: Dependency | null;
  readonly slowLatencyMs: number;
}

export const HEALTHY: Fault = { slow: null, slowLatencyMs: 0 };

export type Outcome = "success" | "timeout" | "rejected";

export interface Call {
  readonly id: number;
  readonly dependency: Dependency;
  readonly startedAt: number;
  phase: "waiting" | "running";
  /** When the call got its permit (drawing only); null while it waits. */
  permittedAt: number | null;
  /** When the running call answers or times out. */
  endsAt: number;
  /** How the running call ends. */
  result: "success" | "timeout";
}

export interface Finished {
  readonly id: number;
  readonly dependency: Dependency;
  readonly startedAt: number;
  /** When it got a permit; null for a rejected call, which never held one. */
  readonly permittedAt: number | null;
  readonly endedAt: number;
  readonly outcome: Outcome;
}

export type Counters = Record<Outcome, number>;

/** A pool for drawing: its name, size and the calls holding or waiting for a permit. */
export interface PoolView {
  readonly name: string;
  readonly config: BulkheadConfig;
  readonly running: readonly Call[];
  readonly waiting: readonly Call[];
}

/** Finished calls kept for drawing. */
const RECENT_MS = 2000;

export class BulkheadSimulation {
  now = 0;
  readonly running: Call[] = [];
  readonly recent: Finished[] = [];
  readonly counters: { [D in Dependency]: Counters } = {
    inventory: { success: 0, timeout: 0, rejected: 0 },
    pricing: { success: 0, timeout: 0, rejected: 0 },
  };
  /** Highest number of permits in use at once, per pool name. */
  readonly peakActive: Record<string, number> = {};
  private readonly pools: Map<string, SemaphoreCore<Call>>;
  private readonly nextArrival: { [D in Dependency]: number };
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    this.pools =
      params.isolation === "shared"
        ? new Map([["shared", new SemaphoreCore<Call>(params.shared)]])
        : new Map(DEPENDENCIES.map((d) => [d, new SemaphoreCore<Call>(params.perDependency[d])]));
    // Offset the two streams by half an interval so they don't arrive in the same tick.
    this.nextArrival = {
      inventory: 0,
      pricing: 500 / params.dependencies.pricing.callsPerSecond,
    };
  }

  private poolFor(dependency: Dependency): SemaphoreCore<Call> {
    return this.pools.get(this.params.isolation === "shared" ? "shared" : dependency)!;
  }

  get poolViews(): PoolView[] {
    return [...this.pools].map(([name, pool]) => ({
      name,
      config: pool.config,
      running: this.running.filter((c) => this.poolFor(c.dependency) === pool),
      waiting: pool.waitingCalls,
    }));
  }

  /** Moves the clock forward by whole ticks. */
  advance(ms: number, fault: Fault = HEALTHY): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick(fault);
    while ((this.recent[0]?.endedAt ?? Infinity) < this.now - RECENT_MS) this.recent.shift();
  }

  private tick(fault: Fault): void {
    this.now += TICK_MS;
    for (const call of [...this.running]) {
      if (call.endsAt > this.now) continue;
      this.running.splice(this.running.indexOf(call), 1);
      this.finish(call, call.result);
      const pool = this.poolFor(call.dependency);
      for (const expired of pool.expire(this.now)) this.finish(expired, "rejected");
      const next = pool.release();
      if (next) this.start(next, fault);
    }
    for (const pool of this.pools.values()) {
      for (const expired of pool.expire(this.now)) this.finish(expired, "rejected");
    }
    for (const dependency of DEPENDENCIES) {
      const interval = 1000 / this.params.dependencies[dependency].callsPerSecond;
      while (this.nextArrival[dependency] <= this.now) {
        this.arrive(dependency, fault);
        this.nextArrival[dependency] += interval;
      }
    }
    for (const [name, pool] of this.pools) {
      this.peakActive[name] = Math.max(this.peakActive[name] ?? 0, pool.activeCalls);
    }
  }

  private arrive(dependency: Dependency, fault: Fault): void {
    const call: Call = {
      id: this.nextId++,
      dependency,
      startedAt: this.now,
      phase: "waiting",
      permittedAt: null,
      endsAt: Infinity,
      result: "success",
    };
    const admission = this.poolFor(dependency).tryEnter(call, this.now);
    if (admission === "permitted") this.start(call, fault);
    else if (admission === "rejected") this.finish(call, "rejected");
  }

  private start(call: Call, fault: Fault): void {
    const { latencyMs } = this.params.dependencies[call.dependency];
    const base = fault.slow === call.dependency ? fault.slowLatencyMs : latencyMs;
    const answerMs = Math.max(TICK_MS, Math.round(base * (0.75 + 0.5 * this.random())));
    const timedOut = answerMs >= this.params.timeoutMs;
    call.phase = "running";
    call.permittedAt = this.now;
    call.result = timedOut ? "timeout" : "success";
    call.endsAt =
      this.now + Math.ceil(Math.min(answerMs, this.params.timeoutMs) / TICK_MS) * TICK_MS;
    this.running.push(call);
  }

  private finish(call: Call, outcome: Outcome): void {
    this.counters[call.dependency][outcome] += 1;
    this.recent.push({
      id: call.id,
      dependency: call.dependency,
      startedAt: call.startedAt,
      permittedAt: call.permittedAt,
      endedAt: this.now,
      outcome,
    });
  }
}

/** The thumbnail: shared pool vs a pool per dependency, inventory slow from 2 s to 5.5 s. */
export const THUMBNAIL_SCENARIO = {
  base: {
    isolation: "shared",
    shared: { maxConcurrentCalls: 20, maxWaitDurationMs: 0 },
    perDependency: {
      inventory: { maxConcurrentCalls: 10, maxWaitDurationMs: 0 },
      pricing: { maxConcurrentCalls: 10, maxWaitDurationMs: 0 },
    },
    timeoutMs: 2000,
    dependencies: {
      inventory: { callsPerSecond: 20, latencyMs: 50 },
      pricing: { callsPerSecond: 20, latencyMs: 50 },
    },
  },
  periodMs: 8_000,
  /** Shown when motion is reduced: mid-slowdown, the shared pool is full. */
  stillAtMs: 4_500,
  faultAt: (ms: number): Fault =>
    ms >= 2000 && ms < 5500 ? { slow: "inventory", slowLatencyMs: 3000 } : HEALTHY,
} as const satisfies {
  base: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  faultAt: (ms: number) => Fault;
};

/** Replays one run of the thumbnail scenario up to `ms`, in 50 ms steps. */
export function replayThumbnail(isolation: Isolation, ms: number): BulkheadSimulation {
  const simulation = new BulkheadSimulation({ ...THUMBNAIL_SCENARIO.base, isolation });
  const step = 50;
  while (simulation.now + step <= ms) {
    simulation.advance(step, THUMBNAIL_SCENARIO.faultAt(simulation.now));
  }
  return simulation;
}
