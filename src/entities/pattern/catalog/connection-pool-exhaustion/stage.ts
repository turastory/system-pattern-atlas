import {
  BUCKET_MS,
  type Bucket,
  type ConnectionPoolSimulation,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { Permit } from "@/shared/sim/permits";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The run starts its trigger here, as the thumbnail scenario does. */
export const TRIGGER_MS = 2000;
/** A connection held longer than this is drawn red: healthy queries take 20 to 200 ms. */
export const LONG_HOLD_MS = 1000;

/** PostgreSQL's defaults for the server-side ceiling (drawn, not modelled). */
export const PG_MAX_CONNECTIONS = 100;
export const PG_SUPERUSER_RESERVED = 3;

/** The letter inside a connection cell naming the endpoint that holds it. */
export const TAG = { orders: "O", reports: "R" } as const;

/** Finished buckets whose start is in the last `ms` before the current bucket. */
export function lastWindow(sim: ConnectionPoolSimulation, ms = 1000): [number, number] {
  const end = Math.floor((sim.now + 1e-9) / BUCKET_MS) * BUCKET_MS;
  return [end - ms, end];
}

/** Totals over the last second. */
export function recentTotals(sim: ConnectionPoolSimulation, ms = 1000) {
  const [from, to] = lastWindow(sim, ms);
  return sim.totals(from, to);
}

/**
 * /orders latency to show: the mean of requests that finished in the last second, or, when none
 * finished, how long the oldest /orders request has been waiting (`waiting` true).
 */
export function ordersLatency(sim: ConnectionPoolSimulation): {
  readonly ms: number;
  readonly waiting: boolean;
} {
  const [from, to] = lastWindow(sim);
  const mean = sim.ordersMeanLatency(from, to);
  if (mean >= 0) return { ms: mean, waiting: false };
  const oldest = sim.waiters().find((wait) => wait.endpoint === "orders");
  return { ms: oldest ? oldest.waitedMs : sim.params.ordersQueryMs, waiting: oldest !== undefined };
}

/** "20ms" under a second, "4.0s" above. */
export function formatMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

/** A latency is fine while near the query time, amber when it waits, red past a second. */
export function latencyTone(ms: number): Tone {
  if (ms >= LONG_HOLD_MS) return "fail";
  if (ms > 100) return "block";
  return "on";
}

/** One cell per connection of `pool`, in connection order. */
export function permitsOf(sim: ConnectionPoolSimulation, pool: "main" | "reports"): Permit[] {
  return sim
    .connections()
    .filter((view) => view.pool === pool)
    .map((view) =>
      view.holder === null
        ? { tone: "idle" as const }
        : {
            tone: view.leaked || view.heldMs > LONG_HOLD_MS ? ("fail" as const) : ("on" as const),
            tag: TAG[view.holder],
          },
    );
}

/** Connections of `pool` in use. */
export function inUse(sim: ConnectionPoolSimulation, pool: "main" | "reports"): number {
  return sim.connections().filter((view) => view.pool === pool && view.holder !== null).length;
}

/** Requests waiting on `pool`. */
export function waitingOn(sim: ConnectionPoolSimulation, pool: "main" | "reports"): number {
  return sim.waiters().filter((wait) => wait.pool === pool).length;
}

/**
 * Positions (0 to 1) of the dots moving along a lane: one per `perDot` requests per second, at
 * most `maxDots`, all at the same speed so a busier lane looks denser.
 */
export function laneDots(rate: number, now: number, perDot = 25, maxDots = 5): number[] {
  const dots = rate <= 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: dots }, (_, dot) => (now / 900 + dot / dots) % 1);
}

/** How each numbered step looks now: lit while that part of the failure is happening. */
export function stepTones(sim: ConnectionPoolSimulation, isLeak: boolean): readonly Tone[] {
  const recent = recentTotals(sim, 1000);
  const triggered = sim.triggeredAt !== null;
  const ordersWaiting = sim.waiters().some((wait) => wait.endpoint === "orders");
  const full = inUse(sim, "main") >= sim.params.maximumPoolSize;
  return [
    triggered ? (isLeak ? "fail" : sim.params.statementTimeout > 0 ? "block" : "fail") : "idle",
    full && waitingOn(sim, "main") > 0 ? "block" : "idle",
    ordersWaiting ? "block" : "idle",
    recent.ordersFailed > 0 ? "fail" : "idle",
  ];
}

export type StagePhase = "steady" | "waiting" | "timing-out" | "held";

/**
 * What the stage reports about /orders: "timing-out" while /orders requests fail past
 * connectionTimeout, "waiting" while they wait for a connection, "held" once the trigger fired
 * and they still run at query speed. A separate /reports pool timing out leaves /orders "held".
 */
export function stagePhase(sim: ConnectionPoolSimulation): StagePhase {
  if (recentTotals(sim).ordersFailed > 0) return "timing-out";
  if (sim.waiters().some((wait) => wait.endpoint === "orders")) return "waiting";
  return sim.triggeredAt !== null && sim.now - sim.triggeredAt > 1000 ? "held" : "steady";
}

/** Buckets for the strip: the last `count` finished buckets, oldest first, padded with null. */
export function recentBuckets(sim: ConnectionPoolSimulation, count: number): (Bucket | null)[] {
  const finished = Math.floor((sim.now + 1e-9) / BUCKET_MS);
  return Array.from({ length: count }, (_, index) => {
    const at = finished - count + index;
    return at >= 0 ? (sim.buckets[at] ?? null) : null;
  });
}

/** Mean /orders latency in a bucket, or null when none finished in it. */
export function bucketLatency(bucket: Bucket | null): number | null {
  if (!bucket) return null;
  const count = bucket.ordersOk + bucket.ordersFailed;
  return count === 0 ? null : bucket.ordersLatencyMs / count;
}

/** A bucket's latency for a line: a gap (no finished request) repeats the value before it. */
export function latencySeries(buckets: readonly (Bucket | null)[]): number[] {
  let last = 0;
  return buckets.map((bucket) => {
    const value = bucketLatency(bucket);
    if (value !== null) last = value;
    return bucket ? last : 0;
  });
}
