/**
 * Utilization, Saturation and Errors of a container's CPU and memory from its cgroup v2 files,
 * read twice some time apart (inside the container: /sys/fs/cgroup).
 *
 * - CPU utilization: Δ usage_usec (cpu.stat) over elapsed time times the quota (cpu.max).
 * - CPU saturation: Δ nr_throttled / Δ nr_periods, the share of periods in which the quota ran
 *   out, and Δ "some" total of cpu.pressure over elapsed time, the share of time a task waited.
 * - Memory: memory.current / memory.max, Δ "some" total of memory.pressure, Δ oom_kill.
 *
 * The recorded use-method runs check cpuUse against the samples read from the colima VM.
 */

/** "key value" lines, as in cpu.stat and memory.events. */
export function parseKeyed(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of text.trim().split("\n")) {
    const [key, value] = line.trim().split(/\s+/);
    if (key && value !== undefined) out[key] = Number(value);
  }
  return out;
}

/** cpu.max is "$MAX $PERIOD"; quota is null for "max" (no limit). */
export function parseCpuMax(text: string): { quota: number | null; period: number } {
  const [max = "", period = ""] = text.trim().split(/\s+/);
  return { quota: max === "max" ? null : Number(max), period: Number(period) };
}

/** The "some" line's total stall time in microseconds, from a PSI file such as cpu.pressure. */
export function parseSomeTotal(text: string): number {
  const some = text.split("\n").find((line) => line.startsWith("some "));
  const total = some?.match(/total=(\d+)/)?.[1];
  if (total === undefined) throw new Error("no some total");
  return Number(total);
}

/** The files CPU USE needs, read at `atMs`. */
export interface CpuFiles {
  readonly atMs: number;
  readonly cpuMax: string;
  readonly cpuStat: string;
  readonly cpuPressure: string;
}

export interface CpuUse {
  /** Share of the quota used (of one CPU when there is no quota). */
  readonly utilization: number;
  /** Share of CFS periods in which the quota ran out. */
  readonly throttledShare: number;
  /** Share of time at least one task waited for CPU. */
  readonly pressure: number;
}

export function cpuUse(a: CpuFiles, b: CpuFiles): CpuUse {
  const elapsedUs = (b.atMs - a.atMs) * 1000;
  const { quota, period } = parseCpuMax(b.cpuMax);
  const capacity = quota === null ? elapsedUs : (elapsedUs * quota) / period;
  const sa = parseKeyed(a.cpuStat);
  const sb = parseKeyed(b.cpuStat);
  const periods = (sb.nr_periods ?? 0) - (sa.nr_periods ?? 0);
  return {
    utilization: ((sb.usage_usec ?? 0) - (sa.usage_usec ?? 0)) / capacity,
    throttledShare: periods > 0 ? ((sb.nr_throttled ?? 0) - (sa.nr_throttled ?? 0)) / periods : 0,
    pressure: (parseSomeTotal(b.cpuPressure) - parseSomeTotal(a.cpuPressure)) / elapsedUs,
  };
}

/** The files memory USE needs, read at `atMs`. */
export interface MemoryFiles {
  readonly atMs: number;
  readonly memoryCurrent: string;
  readonly memoryMax: string;
  readonly memoryPressure: string;
  readonly memoryEvents: string;
}

export interface MemoryUse {
  /** memory.current / memory.max at the second reading; 0 without a limit. */
  readonly utilization: number;
  /** Share of time at least one task stalled on memory. */
  readonly pressure: number;
  /** Processes the OOM killer killed in between. */
  readonly oomKills: number;
}

export function memoryUse(a: MemoryFiles, b: MemoryFiles): MemoryUse {
  const max = b.memoryMax.trim();
  return {
    utilization: max === "max" ? 0 : Number(b.memoryCurrent) / Number(max),
    pressure:
      (parseSomeTotal(b.memoryPressure) - parseSomeTotal(a.memoryPressure)) /
      ((b.atMs - a.atMs) * 1000),
    oomKills:
      (parseKeyed(b.memoryEvents).oom_kill ?? 0) - (parseKeyed(a.memoryEvents).oom_kill ?? 0),
  };
}
