import {
  BUCKET_MS,
  CRASH_QUEUE,
  type CascadingFailureSimulation,
  type ReplicaView,
} from "@/entities/pattern/catalog/cascading-failure/simulation";
import type { Tone } from "@/shared/sim/palette";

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
