/**
 * What a container's resources become on a Linux node, as the kubelet computes them
 * (Kubernetes v1.34.2, pkg/kubelet/cm/helpers_linux.go, pkg/apis/core/v1/helper/qos and
 * pkg/kubelet/qos/policy.go), plus the scheduler's fit check. The recorded runs on this page
 * compared cpu.max, the QoS class and oom_score_adj of every Pod they started with these.
 */

/** "500m", "1" or "1.5" CPU as millicores. */
export function milliCPU(quantity: string): number {
  const match = /^(\d+(?:\.\d+)?)(m?)$/.exec(quantity);
  if (!match) throw new Error(`not a CPU quantity: ${quantity}`);
  return match[2] === "m" ? Number(match[1]) : Math.round(Number(match[1]) * 1000);
}

const BINARY: Record<string, number> = { Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30 };

/** "64Mi", "1Gi" or a plain byte count as bytes. */
export function bytes(quantity: string): number {
  const match = /^(\d+)(Ki|Mi|Gi)?$/.exec(quantity);
  if (!match) throw new Error(`not a memory quantity: ${quantity}`);
  return Number(match[1]) * (match[2] ? BINARY[match[2]]! : 1);
}

/** The default CFS period, 100 ms in microseconds. */
export const PERIOD_USEC = 100_000;

/**
 * cpu.max for a CPU limit: the quota is the limit's share of each 100 ms period, at least 1 ms;
 * no limit leaves "max".
 */
export function cpuMax(limit?: string): string {
  if (limit === undefined) return `max ${PERIOD_USEC}`;
  const quota = Math.max(1_000, Math.floor((milliCPU(limit) * PERIOD_USEC) / 1000));
  return `${quota} ${PERIOD_USEC}`;
}

export interface Resources {
  readonly requests?: { readonly cpu?: string; readonly memory?: string };
  readonly limits?: { readonly cpu?: string; readonly memory?: string };
}

export type QosClass = "Guaranteed" | "Burstable" | "BestEffort";

/**
 * A request left out next to a limit is set to the limit at admission (Kubernetes docs, "Requests
 * and limits"), so read the requests through this.
 */
function effective(r: Resources) {
  return {
    cpu: { request: r.requests?.cpu ?? r.limits?.cpu, limit: r.limits?.cpu },
    memory: { request: r.requests?.memory ?? r.limits?.memory, limit: r.limits?.memory },
  };
}

/** The Pod's QoS class from its containers' requests and limits. */
export function qosClass(containers: readonly Resources[]): QosClass {
  const all = containers.map(effective);
  const none = all.every(
    (c) => !c.cpu.request && !c.cpu.limit && !c.memory.request && !c.memory.limit,
  );
  if (none) return "BestEffort";
  const equal = all.every(
    (c) =>
      c.cpu.limit !== undefined &&
      c.memory.limit !== undefined &&
      milliCPU(c.cpu.request!) === milliCPU(c.cpu.limit) &&
      bytes(c.memory.request!) === bytes(c.memory.limit),
  );
  return equal ? "Guaranteed" : "Burstable";
}

/**
 * oom_score_adj the kubelet gives a container: -997 for Guaranteed, 1000 for BestEffort, and for
 * Burstable 1000 minus the memory request in thousandths of the node's memory, kept within 3..999.
 * The lower bound 3 is 1000 + (-997) in kubelet v1.34.2 (pkg/kubelet/qos/policy.go); the
 * node-pressure eviction docs' table writes it as 2. The kernel's OOM killer adds this to the
 * share of memory a process uses and picks the highest result first.
 */
export function oomScoreAdj(qos: QosClass, memoryRequest: number, nodeMemory: number): number {
  if (qos === "Guaranteed") return -997;
  if (qos === "BestEffort") return 1000;
  const adj = 1000 - Math.floor((1000 * memoryRequest) / nodeMemory);
  return Math.min(999, Math.max(3, adj));
}

/**
 * The scheduler's check for one resource: the requests already placed on the node plus the new
 * Pod's must not exceed the node's allocatable amount, whatever the actual use is.
 */
export function fits(allocatable: number, placed: readonly number[], request: number): boolean {
  return placed.reduce((sum, n) => sum + n, 0) + request <= allocatable;
}

export interface CpuStat {
  readonly nr_periods: number;
  readonly nr_throttled: number;
  readonly throttled_usec: number;
  readonly usage_usec: number;
}

/** What happened between two cpu.stat readings: CPU used, and how often the limit stopped it. */
export function throttling(before: CpuStat, after: CpuStat, wallUsec: number) {
  const periods = after.nr_periods - before.nr_periods;
  const throttled = after.nr_throttled - before.nr_throttled;
  return {
    /** Average CPUs used over the wall time. */
    cpus: (after.usage_usec - before.usage_usec) / wallUsec,
    periods,
    throttled,
    throttledShare: periods === 0 ? 0 : throttled / periods,
    throttledMs: (after.throttled_usec - before.throttled_usec) / 1000,
  };
}
