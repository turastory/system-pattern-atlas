import {
  BulkheadSimulation,
  HEALTHY,
  type Dependency,
  type Fault,
  type Isolation,
  type SimulationParams,
} from "@/entities/pattern/catalog/bulkhead/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { Permit } from "@/shared/sim/permits";
import type { SlotItem } from "@/shared/sim/slots";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How long a slowdown lasts, as in the thumbnail scenario (2 s to 5.5 s). */
export const SLOWDOWN_MS = 3500;

/** Inventory answers slowly from `from` to `until`, taking about `latencyMs` per call. */
export interface Slowdown {
  readonly from: number;
  readonly until: number;
  readonly latencyMs: number;
}

/** The run starts with the thumbnail's slowdown so the contrast shows without a click. */
export const FIRST_SLOWDOWN: Slowdown = { from: 2000, until: 5500, latencyMs: 3000 };

export function faultAt(slowdown: Slowdown | null, ms: number): Fault {
  return slowdown && ms >= slowdown.from && ms < slowdown.until
    ? { slow: "inventory", slowLatencyMs: slowdown.latencyMs }
    : HEALTHY;
}

/** How long a call takes to cross a lane on the stage (drawing only). */
export const HOP_MS = 140;
/** A permit held longer than this is drawn as stuck: healthy calls take about 50 ms. */
export const STUCK_MS = 300;
/** Rejections this recent light the dependency and the pool. */
export const FLASH_MS = 400;

/** The letter inside a permit cell naming the dependency that holds it. */
export const TAG: Record<Dependency, string> = { inventory: "I", pricing: "P" };

/** A call that got a permit, keyed for a SlotTracker by when it got the permit. */
export interface HeldCall extends SlotItem {
  readonly dependency: Dependency;
}

/** Calls in pool `pool` ("shared" or a dependency) holding a permit now or recently. */
export function heldCalls(sim: BulkheadSimulation, pool: string): HeldCall[] {
  const inPool = (dependency: Dependency) => pool === "shared" || pool === dependency;
  const done = sim.recent.flatMap((call) =>
    call.permittedAt !== null && inPool(call.dependency)
      ? [
          {
            id: call.id,
            dependency: call.dependency,
            startedAt: call.permittedAt,
            endedAt: call.endedAt,
          },
        ]
      : [],
  );
  const running = sim.running.flatMap((call) =>
    call.permittedAt !== null && inPool(call.dependency)
      ? [{ id: call.id, dependency: call.dependency, startedAt: call.permittedAt, endedAt: null }]
      : [],
  );
  return [...done, ...running];
}

/** A held permit is ink, or red once its call has been held past STUCK_MS. */
export function permitOf(call: HeldCall | null, now: number): Permit | null {
  if (!call || call.endedAt !== null) return null;
  return { tone: now - call.startedAt > STUCK_MS ? "fail" : "on", tag: TAG[call.dependency] };
}

/** Held permits in order of when they were taken, for the thumbnail (no stable slots there). */
export function packedPermits(sim: BulkheadSimulation, pool: string): Permit[] {
  return heldCalls(sim, pool)
    .filter((call) => call.endedAt === null)
    .sort((a, b) => a.startedAt - b.startedAt)
    .flatMap((call) => permitOf(call, sim.now) ?? []);
}

/** Calls to `dependency` that ended with `outcome` in the last `withinMs`. */
export function recentCount(
  sim: BulkheadSimulation,
  dependency: Dependency,
  outcome: "rejected" | "timeout",
  withinMs: number,
): number {
  return sim.recent.filter(
    (call) =>
      call.dependency === dependency &&
      call.outcome === outcome &&
      sim.now - call.endedAt < withinMs,
  ).length;
}

export interface CallPacket {
  readonly key: string;
  readonly dependency: Dependency;
  /** `request`: service to pool. `call`: pool to dependency. */
  readonly lane: "request" | "call";
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/**
 * Packets: a call reaching the pool, waiting at its door (amber), crossing to the dependency
 * once it holds a permit, and coming back: an answer (ink), a timeout (red x) or a rejection
 * from the pool to the service (amber x).
 */
export function callPackets(sim: BulkheadSimulation): CallPacket[] {
  const { now } = sim;
  const packets: CallPacket[] = [];
  for (const pool of sim.poolViews) {
    for (const call of pool.waiting) {
      packets.push({
        key: `w${call.id}`,
        dependency: call.dependency,
        lane: "request",
        t: Math.min(0.9, (now - call.startedAt) / HOP_MS),
        tone: "block",
      });
    }
  }
  for (const call of sim.running) {
    const age = now - call.startedAt;
    if (age < HOP_MS) {
      packets.push({
        key: `q${call.id}`,
        dependency: call.dependency,
        lane: "request",
        t: age / HOP_MS,
        tone: "on",
      });
    }
    const held = call.permittedAt === null ? Infinity : now - call.permittedAt;
    if (held < HOP_MS) {
      packets.push({
        key: `c${call.id}`,
        dependency: call.dependency,
        lane: "call",
        t: held / HOP_MS,
        tone: "on",
      });
    }
  }
  for (const call of sim.recent) {
    const age = now - call.endedAt;
    if (age >= HOP_MS) continue;
    const t = 1 - age / HOP_MS;
    if (call.outcome === "rejected") {
      packets.push({
        key: `r${call.id}`,
        dependency: call.dependency,
        lane: "request",
        t,
        tone: "block",
        mark: "x",
      });
    } else {
      const failed = call.outcome === "timeout";
      packets.push({
        key: `a${call.id}`,
        dependency: call.dependency,
        lane: "call",
        t,
        tone: failed ? "fail" : "on",
        ...(failed ? { mark: "x" as const } : {}),
      });
    }
  }
  return packets;
}

/** Pricing rejections per bucket in both runs, for the strip under the diagram. */
export const BUCKET_MS = 250;
export const HISTORY_BUCKETS = 40;

export interface Bucket {
  readonly shared: number;
  readonly split: number;
  readonly slow: boolean;
}

/** Records pricing rejections of the two runs per BUCKET_MS; call after every tick. */
export class History {
  readonly buckets: Bucket[] = [];
  private nextAt = BUCKET_MS;
  private last = { shared: 0, split: 0 };

  record(shared: BulkheadSimulation, split: BulkheadSimulation, slow: boolean): void {
    if (shared.now < this.nextAt) return;
    const now = {
      shared: shared.counters.pricing.rejected,
      split: split.counters.pricing.rejected,
    };
    this.buckets.push({
      shared: now.shared - this.last.shared,
      split: now.split - this.last.split,
      slow,
    });
    if (this.buckets.length > HISTORY_BUCKETS) this.buckets.shift();
    this.last = now;
    this.nextAt += BUCKET_MS;
  }
}

/** The two runs the stage compares: one shared pool and a pool per dependency. */
export interface Runs {
  readonly shared: BulkheadSimulation;
  readonly split: BulkheadSimulation;
}

export function newRuns(params: SimulationParams): Runs {
  const run = (isolation: Isolation) => new BulkheadSimulation({ ...params, isolation });
  return { shared: run("shared"), split: run("per-dependency") };
}
