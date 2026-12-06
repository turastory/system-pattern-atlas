/**
 * The USE method as recorded runs (research/verify/use-method, copied to recordedRuns.ts).
 * Local runs on one machine: every container shares a colima VM (4 vCPUs, Linux 6.8, cgroup v2)
 * on a 14-core host, with other containers running. A sampler container reads each workload's
 * cgroup directory from outside every 100 ms.
 * - us/cpu-steady: --cpus 1, one thread runs 6 ms of CPU then sleeps 4 ms, 20 s.
 * - us/cpu-burst: --cpus 1, every 250 ms 4 threads each run 40 ms of CPU at once, 20 s.
 * - us/cpu-wide: the same bursts under --cpus 4.
 * - us/memory: --memory 64m, 48 MiB of page cache, then a child allocates 8 MiB every 300 ms.
 * - us/pool-90 and us/pool-125: a pool of 4 held 50 ms per use (80 callers/s at most), 72 and
 *   100 callers/s, 1 s acquire timeout, 20 s.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - Two rows of 100 ms CPU bars fill in left to right, both averaging about 60% of one CPU.
 * - The steady row stays level; the burst row jumps to the quota and drops to zero.
 * - Orange ticks under the burst row mark the 100 ms reads in which the quota ran out.
 */
import { RECORDED } from "@/entities/pattern/catalog/use-method/recordedRuns";

export type SceneId = "average" | "throttle" | "psi" | "memory" | "pool";
export const CPU_RUNS = ["us/cpu-steady", "us/cpu-burst", "us/cpu-wide"] as const;
export type CpuRun = (typeof CPU_RUNS)[number];

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}
const num = (run: string, node: string, metric: string) => Number(recorded(run, node, metric));

/** A sample at `ms` from the workload start. */
export interface Sample {
  readonly ms: number;
  readonly value: number;
}
const series = (run: string, node: string, metric: string): Sample[] =>
  recorded(run, node, metric)
    .split(",")
    .map((pair) => {
      const [ms, value] = pair.split(":");
      return { ms: Number(ms), value: Number(value) };
    });

/** Raw cgroup values at the edges of the 18 s window, as "key=value" pairs. */
export function edge(run: CpuRun, which: "window_first" | "window_last"): Record<string, number> {
  return Object.fromEntries(
    recorded(run, "cgroup", which)
      .split(" ")
      .map((kv) => kv.split("="))
      .map(([k, v]) => [k, Number(v)]),
  );
}

export interface CpuCase {
  readonly quotaCpus: number;
  readonly utilization: number;
  readonly periods: number;
  readonly throttled: number;
  readonly throttledShare: number;
  readonly pressure: number;
  readonly per100ms: Sample[];
  readonly per1s: Sample[];
  readonly throttled100ms: Sample[];
  /** Wall time of one unit of work: a 6 ms chunk (steady) or a 4 x 40 ms burst. */
  readonly wallP50: number;
  readonly wallP99: number;
  readonly walls: number[];
}

const cpuCase = (run: CpuRun): CpuCase => {
  const unit = run === "us/cpu-steady" ? "chunk" : "burst";
  return {
    quotaCpus: num(run, "cgroup", "quota_cpus"),
    utilization: num(run, "cgroup", "utilization"),
    periods: num(run, "cgroup", "periods"),
    throttled: num(run, "cgroup", "throttled"),
    throttledShare: num(run, "cgroup", "throttled_share"),
    pressure: num(run, "cgroup", "cpu_pressure_some"),
    per100ms: series(run, "cgroup", "utilization_100ms"),
    per1s: series(run, "cgroup", "utilization_1s"),
    throttled100ms: series(run, "cgroup", "throttled_100ms"),
    wallP50: num(run, "workload", `${unit}_wall_p50_ms`),
    wallP99: num(run, "workload", `${unit}_wall_p99_ms`),
    walls: recorded(run, "workload", `${unit}_walls_ms`).split(",").map(Number),
  };
};

export const CPU: Record<CpuRun, CpuCase> = {
  "us/cpu-steady": cpuCase("us/cpu-steady"),
  "us/cpu-burst": cpuCase("us/cpu-burst"),
  "us/cpu-wide": cpuCase("us/cpu-wide"),
};

const M = "us/memory";
export const MEMORY = {
  max: num(M, "cgroup", "memory_max"),
  peak: num(M, "cgroup", "memory_peak"),
  current: series(M, "cgroup", "memory_series"),
  pressure: series(M, "cgroup", "memory_pressure_series"),
  pressureTotalMs: num(M, "cgroup", "memory_pressure_total_ms"),
  maxEvents: num(M, "cgroup", "max_events"),
  oomKill: num(M, "cgroup", "oom_kill"),
  firstMaxEventMs: num(M, "cgroup", "first_max_event_ms"),
  oomKillMs: num(M, "cgroup", "oom_kill_ms"),
  cacheWrittenMs: num(M, "workload", "cache_written_ms"),
  /** ms from start: MiB the child had allocated. */
  allocations: series(M, "workload", "allocations"),
  childEnd: recorded(M, "workload", "child_end"),
  containerOomKilled: recorded(M, "workload", "container_oom_killed") === "true",
};

export const POOL_RUNS = ["us/pool-90", "us/pool-125"] as const;
export type PoolRun = (typeof POOL_RUNS)[number];
const poolCase = (run: PoolRun) => ({
  rate: run === "us/pool-90" ? 72 : 100,
  served: num(run, "pool", "served"),
  timeouts: num(run, "pool", "timeouts"),
  utilization: num(run, "pool", "utilization"),
  meanWaiting: num(run, "pool", "mean_waiting"),
  maxWaiting: num(run, "pool", "max_waiting"),
  waitP50: num(run, "pool", "wait_p50_ms"),
  waitP99: num(run, "pool", "wait_p99_ms"),
  /** ms from start, connections in use (of 4), callers waiting. */
  samples: recorded(run, "pool", "series")
    .split(",")
    .map((triple) => {
      const [ms = 0, inUse = 0, waiting = 0] = triple.split(":").map(Number);
      return { ms, inUse, waiting };
    }),
});
export const POOL = {
  size: 4,
  serviceMs: 50,
  capacityPerSecond: 80,
  "us/pool-90": poolCase("us/pool-90"),
  "us/pool-125": poolCase("us/pool-125"),
};

export const ENV = {
  cores: num("us/env", "host", "cores"),
  vmCpus: Number(recorded("us/env", "host", "docker_vm").split(" ")[0]),
  kernel: recorded("us/env", "host", "kernel"),
  cgroup: recorded("us/env", "host", "cgroup"),
  otherContainers: num("us/env", "host", "other_containers"),
  promtoolTest: recorded("us/promtool", "promtool", "promtool_test"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every bar drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
