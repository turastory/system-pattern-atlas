/**
 * One chaos experiment's decisions: which users are in the experiment and control groups, whether
 * the hypothesis "the steady state continues in both groups" holds, when to abort, and the fix
 * the lab's first run called for (a dependency timeout with a fallback). Same rules as
 * experiment.go; Chaos Mesh names where it has one (fixed-percent, failureThreshold).
 */

export type Group = "experiment" | "control" | "other";

/** FNV-1a, 32 bits, as Go's hash/fnv New32a. */
export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * Puts `percent`% of users in the experiment group and the next `percent`% in the control group,
 * by a stable hash of the user ID. Above 50% there is no room for a control group.
 */
export function assign(user: string, percent: number): Group {
  const bucket = fnv1a32(user) % 100;
  if (bucket < percent) return "experiment";
  if (percent <= 50 && bucket < 2 * percent) return "control";
  return "other";
}

/** The steady-state metric of one group, as the client saw it. */
export interface GroupStats {
  readonly requests: number;
  readonly ok: number;
  readonly p99Ms: number;
}

/** The measurable output that means "working normally". */
export interface SteadyState {
  readonly minSuccess: number;
  readonly maxP99Ms: number;
}

export function successRate(stats: Pick<GroupStats, "requests" | "ok">): number {
  return stats.requests === 0 ? 1 : stats.ok / stats.requests;
}

export function inSteadyState(steady: SteadyState, stats: GroupStats): boolean {
  return successRate(stats) >= steady.minSuccess && stats.p99Ms <= steady.maxP99Ms;
}

export type Verdict = "holds" | "disproved" | "inconclusive";

/**
 * Compares the groups. When the control group is out of the steady state too, the cause may lie
 * outside the experiment, so the run proves nothing either way.
 */
export function judge(steady: SteadyState, control: GroupStats, experiment: GroupStats): Verdict {
  if (!inSteadyState(steady, control)) return "inconclusive";
  return inSteadyState(steady, experiment) ? "holds" : "disproved";
}

/** Nearest-rank 99th percentile. */
export function p99(latencies: readonly number[]): number {
  if (latencies.length === 0) return 0;
  const sorted = latencies.toSorted((a, b) => a - b);
  return sorted[Math.ceil(0.99 * sorted.length) - 1] ?? 0;
}

/** Stops the experiment after `failureThreshold` checks in a row below `minSuccess`. */
export class AbortMonitor {
  private bad = 0;

  constructor(
    readonly minSuccess: number,
    readonly failureThreshold: number,
  ) {}

  /** Takes the experiment group's requests finished since the last check; true means abort. */
  check(window: Pick<GroupStats, "requests" | "ok">): boolean {
    this.bad = successRate(window) < this.minSuccess ? this.bad + 1 : 0;
    return this.bad >= this.failureThreshold;
  }
}

/** Calls `call` with a deadline and returns `fallback` when it fails or runs out of time. */
export async function callWithFallback<T>(
  call: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  fallback: T,
): Promise<{ readonly value: T; readonly degraded: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const timedOut = new Promise<never>((_, reject) =>
    controller.signal.addEventListener("abort", () => reject(new Error("timeout"))),
  );
  try {
    return { value: await Promise.race([call(controller.signal), timedOut]), degraded: false };
  } catch {
    return { value: fallback, degraded: true };
  } finally {
    clearTimeout(timer);
  }
}
