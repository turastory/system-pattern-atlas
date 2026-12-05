/**
 * Where the next replica of a Deployment goes under a zone topology spread constraint, the way
 * the Kubernetes scheduler decides it, reduced to pod counts per zone.
 *
 * - maxSkew: the most the count in one zone may exceed the smallest count among the zones.
 * - whenUnsatisfiable "DoNotSchedule" (the default) leaves the pod Pending when every zone that
 *   can take it would break maxSkew. "ScheduleAnyway" still places it, preferring the zone that
 *   keeps the skew smallest.
 * - A zone whose nodes cannot take new pods (lost, tainted) is not a candidate, but with the
 *   default nodeTaintsPolicy (Ignore) its nodes still count as a domain, so its count still sets
 *   the minimum.
 *
 * https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/
 * The multi-az entry checks this against replacements recorded on k3s v1.34.2
 * (research/verify/multi-az): with DoNotSchedule they stayed Pending after zone-a was lost, with
 * ScheduleAnyway they went to zone-b and zone-c.
 */

export type WhenUnsatisfiable = "DoNotSchedule" | "ScheduleAnyway";

export interface Zone {
  readonly name: string;
  /** Pods of the Deployment running in the zone (terminating pods excluded). */
  readonly pods: number;
  /** Whether a node in the zone can take a new pod. */
  readonly schedulable: boolean;
}

/** The zone the next pod goes to, or null when it stays Pending. */
export function nextZone(
  zones: readonly Zone[],
  maxSkew: number,
  whenUnsatisfiable: WhenUnsatisfiable = "DoNotSchedule",
): string | null {
  if (maxSkew < 1) throw new Error("maxSkew must be at least 1");
  const candidates = zones.filter((zone) => zone.schedulable);
  if (candidates.length === 0) return null;
  const minimum = Math.min(...zones.map((zone) => zone.pods));
  const byCount = candidates.toSorted((a, b) => a.pods - b.pods);
  const fits = byCount.filter((zone) => zone.pods + 1 - minimum <= maxSkew);
  if (fits[0]) return fits[0].name;
  return whenUnsatisfiable === "ScheduleAnyway" ? (byCount[0]?.name ?? null) : null;
}

/** Places `replicas` pods one at a time; the rest stay Pending. */
export function placeReplicas(
  zones: readonly Zone[],
  replicas: number,
  maxSkew: number,
  whenUnsatisfiable: WhenUnsatisfiable = "DoNotSchedule",
): { readonly zones: readonly Zone[]; readonly pending: number } {
  let current = [...zones];
  for (let placed = 0; placed < replicas; placed++) {
    const name = nextZone(current, maxSkew, whenUnsatisfiable);
    if (name === null) return { zones: current, pending: replicas - placed };
    current = current.map((zone) => (zone.name === name ? { ...zone, pods: zone.pods + 1 } : zone));
  }
  return { zones: current, pending: 0 };
}

/** The share of running pods left when the zone with the most pods is lost. */
export function worstZoneLossShare(zones: readonly Zone[]): number {
  const total = zones.reduce((sum, zone) => sum + zone.pods, 0);
  if (total === 0) return 0;
  return (total - Math.max(...zones.map((zone) => zone.pods))) / total;
}
