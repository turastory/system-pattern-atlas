import {
  BUCKET_MS,
  CRASH_QUEUE,
  type Bucket,
  type CascadingFailureSimulation,
  type ReplicaView,
} from "@/entities/pattern/catalog/cascading-failure/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The run kills the first replica here, as the thumbnail scenario does. */
export const TRIGGER_MS = 2000;

/** Finished buckets whose start is in the last `ms` before the current bucket. */
export function lastWindow(sim: CascadingFailureSimulation, ms = 1000): [number, number] {
  const end = Math.floor((sim.now + 1e-9) / BUCKET_MS) * BUCKET_MS;
  return [end - ms, end];
}

/** Share of `endpoint` requests that succeeded over the last second, or -1 if none finished. */
export function recentSuccess(
  sim: CascadingFailureSimulation,
  endpoint: "search" | "profile",
): number {
  const [from, to] = lastWindow(sim);
  return sim.successRate(endpoint, from, to);
}

/** Totals over the last second. */
export function recentTotals(sim: CascadingFailureSimulation, ms = 1000) {
  const [from, to] = lastWindow(sim, ms);
  return sim.totals(from, to);
}

/** Queue length at which the health check's wait passes its timeout. */
export function checkQueue(sim: CascadingFailureSimulation): number {
  return (sim.params.healthCheck.timeoutMs / 1000) * sim.params.capacityPerReplica;
}

/** A replica: red while down, amber while alive but failing health checks. */
export function replicaTone(view: ReplicaView): Tone | undefined {
  if (view.state === "down") return "fail";
  if (view.state === "unhealthy") return "block";
  return undefined;
}

/** A replica's queue: ink while short, amber past the health check wait, red near the crash. */
export function queueTone(queue: number, check: number): Tone {
  if (queue >= CRASH_QUEUE * 0.8) return "fail";
  if (queue > check) return "block";
  return "on";
}

/**
 * The lane from the load balancer to a replica: grey and dashed when out of rotation, red when
 * the replica is down but still in rotation (connections refused), else by its queue.
 */
export function replicaLane(
  view: ReplicaView,
  check: number,
): { readonly tone: Tone; readonly dashed: boolean } {
  if (!view.inRotation) return { tone: "idle", dashed: true };
  if (view.state === "down") return { tone: "fail", dashed: false };
  return { tone: queueTone(view.queue, check) === "fail" ? "fail" : "on", dashed: false };
}

/**
 * Positions (0 to 1) of the dots moving along a lane: one per `perDot` requests per second, at
 * most `maxDots`, all at the same speed so a busier lane looks denser.
 */
export function laneDots(rate: number, now: number, perDot = 30, maxDots = 6): number[] {
  const dots = rate <= 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: dots }, (_, dot) => (now / 900 + dot / dots) % 1);
}

/** Replicas the load balancer may send to that are alive. */
export function servingCount(views: readonly ReplicaView[]): number {
  return views.filter((view) => view.inRotation && view.state !== "down").length;
}

/** Panic mode: healthy hosts below healthy_panic_threshold, so the load balancer uses all. */
export function isPanicking(sim: CascadingFailureSimulation, views: readonly ReplicaView[]) {
  const threshold = sim.params.healthyPanicThreshold;
  const healthy = views.filter((view) => view.state === "healthy").length;
  return threshold > 0 && (healthy / views.length) * 100 < threshold;
}

/** How each numbered step looks now: lit while that part of the cascade is happening. */
export function stepTones(sim: CascadingFailureSimulation): readonly Tone[] {
  const views = sim.replicaViews();
  const recent = recentTotals(sim, 500);
  const triggered = sim.triggeredAt !== null;
  const serving = servingCount(views);
  // Crashes in the last second, leaving out the trigger itself.
  const [from, to] = lastWindow(sim, 1000);
  const triggerBucket =
    sim.triggeredAt === null ? -1 : Math.floor((sim.triggeredAt - 1e-9) / BUCKET_MS) * BUCKET_MS;
  const crashedLately =
    sim.totals(from, to).crashes - (triggerBucket >= from && triggerBucket < to ? 1 : 0) > 0;
  const down: Tone = views.some((view) => view.state === "down") ? "fail" : "idle";
  const excluded: Tone = views.some((view) => view.state === "unhealthy" && !view.inRotation)
    ? "block"
    : "idle";
  const piled: Tone = !triggered
    ? "idle"
    : crashedLately || serving === 0
      ? "fail"
      : serving === 1
        ? "block"
        : "idle";
  const threads: Tone =
    recent.poolRejected > 0
      ? "fail"
      : sim.busyThreads >= sim.params.threads * 0.8
        ? "block"
        : "idle";
  const profile: Tone = recent.profileFailed > 0 ? "fail" : "idle";
  return [down, excluded, piled, threads, profile];
}

export type StagePhase =
  | { readonly kind: "steady" }
  | { readonly kind: "contained" }
  | { readonly kind: "spreading" }
  | { readonly kind: "collapsed" }
  /** The first dead replica is back, yet the cluster is still failing. */
  | { readonly kind: "stuck" }
  | { readonly kind: "recovered" };

export function stagePhase(sim: CascadingFailureSimulation): StagePhase {
  if (sim.triggeredAt === null) return { kind: "steady" };
  const phase = sim.phase();
  const back = sim.now >= sim.triggeredAt + sim.params.restartMs;
  const views = sim.replicaViews();
  if (phase === "contained") {
    const allWell = views.every((view) => view.state === "healthy" && view.inRotation);
    return allWell && recentSuccess(sim, "search") === 1
      ? { kind: "recovered" }
      : { kind: "contained" };
  }
  if (back) return { kind: "stuck" };
  return { kind: phase };
}

/** The last `count` finished buckets, oldest first, padded at the start with nulls. */
export function recentBuckets(sim: CascadingFailureSimulation, count: number): (Bucket | null)[] {
  const finished = sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now + 1e-9);
  const values = finished.slice(-count);
  return [...Array.from({ length: count - values.length }, () => null), ...values];
}

/** Converts a per-bucket count to a per-second rate. */
export const perSecond = (count: number) => count * (1000 / BUCKET_MS);

/**
 * When each replica last went down, kept beside the model (which only says whether a replica is
 * down). Call `observe` after every model tick; create it together with the model.
 */
export class DownClock {
  private readonly since: (number | null)[] = [];

  observe(sim: CascadingFailureSimulation): void {
    for (const view of sim.replicaViews()) {
      if (view.state !== "down") this.since[view.id] = null;
      else this.since[view.id] ??= sim.now;
    }
  }

  /** Share (0 to 1) of the restart wait still left for replica `id`, or undefined if it's up. */
  left(sim: CascadingFailureSimulation, id: number): number | undefined {
    const since = this.since[id];
    if (since === null || since === undefined) return undefined;
    return Math.max(0, 1 - (sim.now - since) / sim.params.restartMs);
  }
}
