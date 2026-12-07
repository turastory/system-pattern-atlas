/**
 * A PodDisruptionBudget's arithmetic and the eviction decision, as Kubernetes computes them
 * (pkg/controller/disruption/disruption.go and pkg/registry/core/pod/storage/eviction.go).
 * The recorded runs on this page compared every PDB status they saw with disruptionsAllowed.
 */

/** Exactly one of the two, as a number of Pods or a percentage such as "50%". */
export type Budget =
  | { readonly minAvailable: number | string; readonly maxUnavailable?: undefined }
  | { readonly maxUnavailable: number | string; readonly minAvailable?: undefined };

/** A percentage of the workload's desired replicas, rounded up; a number as it is. */
function scaled(value: number | string, replicas: number): number {
  if (typeof value === "number") return value;
  const match = /^(\d+)%$/.exec(value);
  if (!match) throw new Error(`not a number or a percentage: ${value}`);
  return Math.ceil((Number(match[1]) * replicas) / 100);
}

/** status.desiredHealthy: the Ready Pods the budget keeps. */
export function desiredHealthy(budget: Budget, replicas: number): number {
  if (budget.minAvailable !== undefined) return scaled(budget.minAvailable, replicas);
  return Math.max(0, replicas - scaled(budget.maxUnavailable, replicas));
}

/**
 * status.disruptionsAllowed: Ready Pods that are not being deleted (currentHealthy) minus
 * desiredHealthy, never below 0.
 */
export function disruptionsAllowed(budget: Budget, replicas: number, healthy: number): number {
  if (replicas <= 0) return 0;
  return Math.max(0, healthy - desiredHealthy(budget, replicas));
}

export type UnhealthyPodEvictionPolicy = "IfHealthyBudget" | "AlwaysAllow";

export interface EvictedPod {
  readonly phase: "Pending" | "Running" | "Succeeded" | "Failed";
  readonly ready: boolean;
}

export interface BudgetStatus {
  readonly currentHealthy: number;
  readonly desiredHealthy: number;
  readonly disruptionsAllowed: number;
}

/**
 * What the Eviction API answers for one Pod covered by one budget: 201 deletes it (gracefully),
 * 429 asks the caller to try again later.
 * - A Pending, Succeeded or Failed Pod is always evicted.
 * - A Running Pod that is not Ready is evicted under AlwaysAllow, and under IfHealthyBudget (the
 *   default) only while the application has its healthy Pods (currentHealthy >= desiredHealthy).
 * - Otherwise the eviction takes one of disruptionsAllowed, or gets 429 when none is left.
 */
export function evict(
  pod: EvictedPod,
  status: BudgetStatus,
  policy: UnhealthyPodEvictionPolicy = "IfHealthyBudget",
): 201 | 429 {
  if (pod.phase !== "Running") return 201;
  if (!pod.ready) {
    if (policy === "AlwaysAllow") return 201;
    if (status.currentHealthy >= status.desiredHealthy && status.desiredHealthy > 0) return 201;
  }
  return status.disruptionsAllowed > 0 ? 201 : 429;
}
