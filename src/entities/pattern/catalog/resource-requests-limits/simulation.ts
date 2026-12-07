/**
 * Resource requests and limits as recorded runs (research/verify/resource-requests-limits, copied
 * to recordedRuns.ts). Local runs on one machine: k3s v1.34.2, one server node (rr-k3s, cgroup
 * v2) in a container of a colima VM shared with other containers. Pods from
 * snippets/resource-requests-limits/deployment.yaml (requests cpu 200m memory 32Mi, limits cpu
 * 500m memory 64Mi) running hrapp, with the changes each case names.
 * - rr/throttle-nolimit, rr/throttle-limit, rr/throttle-procs: the same seeded Poisson arrivals
 *   (10 req/s of ~20 ms CPU for 60 s) with no CPU limit, cpu 500m, and cpu 500m with
 *   GODEBUG=containermaxprocs=0.
 * - rr/oom-limit, rr/oom-nolimit: a Pod adding 8 MiB every 250 ms up to 96 MiB, with and without
 *   the 64Mi limit, watched for 60 s.
 * - rr/qos: three idle Pods (requests = limits, as written, none).
 * - rr/schedule: 3 replicas requesting cpu 1500m each on a node with 4 CPUs allocatable.
 *
 * Thumbnail scenario (stage.ts THUMB, rr/throttle-nolimit and rr/throttle-limit):
 * - The same requests arrive at two Pods, one without a CPU limit and one with 500m.
 * - Each dot is a request's latency; the limited Pod's dots jump to 100 ms and more.
 * - The viewer should notice the average use is the same and far below the limit.
 */
import { RECORDED } from "@/entities/pattern/catalog/resource-requests-limits/recordedRuns";

export type SceneId = "schedule" | "throttle" | "procs" | "oom" | "qos";

/** The value of `metric` in `run` (and on `node` when several rows share the metric). */
export function recorded(run: string, metric: string, node?: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.metric === metric && (node === undefined || row.node === node),
  );
  if (!found) throw new Error(`no recorded row ${run} ${node ?? ""} ${metric}`);
  return found.value;
}
const num = (run: string, metric: string, node?: string) => Number(recorded(run, metric, node));
const list = (run: string, metric: string) => {
  const value = recorded(run, metric);
  return value === "" ? [] : value.split(",").map(Number);
};

export interface ThrottleRun {
  readonly run: string;
  readonly cpuMax: string;
  readonly gomaxprocs: number;
  readonly requests: number;
  readonly errors: number;
  readonly p50: number;
  readonly p90: number;
  readonly p99: number;
  readonly max: number;
  /** Send time and latency of each request, ms. */
  readonly sent: readonly number[];
  readonly latency: readonly number[];
  /** Average CPUs used over the run. */
  readonly cpus: number;
  readonly periods: number;
  readonly throttled: number;
  readonly throttledMs: number;
  /** Per ~1 s sample: ms from the load start, throttled periods, CPU ms used. */
  readonly perSecond: readonly {
    readonly at: number;
    readonly throttled: number;
    readonly cpuMs: number;
  }[];
  readonly mismatches: number;
}

export function throttleRun(run: string): ThrottleRun {
  return {
    run,
    cpuMax: recorded(run, "cpu_max"),
    gomaxprocs: num(run, "gomaxprocs"),
    requests: num(run, "requests"),
    errors: num(run, "errors"),
    p50: num(run, "p50_ms"),
    p90: num(run, "p90_ms"),
    p99: num(run, "p99_ms"),
    max: num(run, "max_ms"),
    sent: list(run, "sent_ms"),
    latency: list(run, "latency_ms"),
    cpus: num(run, "cpus"),
    periods: num(run, "nr_periods"),
    throttled: num(run, "nr_throttled"),
    throttledMs: num(run, "throttled_ms"),
    perSecond: recorded(run, "per_second")
      .split(",")
      .filter(Boolean)
      .map((entry) => {
        const [at = "0", throttled = "0", cpuMs = "0"] = entry.split(":");
        return { at: Number(at), throttled: Number(throttled), cpuMs: Number(cpuMs) };
      }),
    mismatches: num(run, "resources_mismatches"),
  };
}

export interface OomRun {
  readonly run: string;
  /** Container state changes: ms from kubectl apply, state, restarts, last state. */
  readonly states: readonly {
    readonly at: number;
    readonly state: string;
    readonly restarts: number;
    readonly last: string;
  }[];
  readonly restarts: number;
  readonly lastTerminated: string;
  readonly stateNow: string;
  readonly lastLog: string;
}

export function oomRun(run: string): OomRun {
  return {
    run,
    states: recorded(run, "states")
      .split(" | ")
      .filter(Boolean)
      .map((entry) => {
        const [at = "0", state = "", restarts = "", last = ""] = entry.split(" ");
        return {
          at: Number(at),
          state,
          restarts: Number(restarts.split("=")[1]),
          last: last.split("=")[1] ?? "",
        };
      }),
    restarts: num(run, "restarts"),
    lastTerminated: recorded(run, "last_terminated"),
    stateNow: recorded(run, "state_now"),
    lastLog: recorded(run, "last_log"),
  };
}

export const NOLIMIT = throttleRun("rr/throttle-nolimit");
export const LIMIT = throttleRun("rr/throttle-limit");
export const PROCS = throttleRun("rr/throttle-procs");
export const OOM_LIMIT = oomRun("rr/oom-limit");
export const OOM_NOLIMIT = oomRun("rr/oom-nolimit");

/** When the watch first saw each OOMKilled termination, ms from kubectl apply. */
export function killTimes(run: OomRun): readonly number[] {
  return run.states.filter((s) => s.state.startsWith("terminated/OOMKilled")).map((s) => s.at);
}

export interface QosPod {
  readonly name: "guaranteed" | "burstable" | "besteffort";
  readonly qos: string;
  readonly oomScoreAdj: number;
  readonly cpuMax: string;
  readonly memoryMax: number;
  readonly gomaxprocs: number;
  readonly mismatches: number;
}

export const QOS: readonly QosPod[] = (["guaranteed", "burstable", "besteffort"] as const).map(
  (name) => {
    const kv = Object.fromEntries(
      recorded("rr/qos", "observed", name)
        .replace("cpu.max=max ", "cpu.max=max_")
        .replace(/cpu\.max=(\d+) /, "cpu.max=$1_")
        .split(" ")
        .map((pair) => pair.split("=")),
    );
    return {
      name,
      qos: kv.qos ?? "",
      oomScoreAdj: Number(kv.oom_score_adj),
      cpuMax: (kv["cpu.max"] ?? "").replace("_", " "),
      memoryMax: Number(kv["memory.max"]),
      gomaxprocs: Number(kv.gomaxprocs),
      mismatches: num("rr/qos", "resources_mismatches", name),
    };
  },
);

export const SCHEDULE = {
  requestsBefore: num("rr/schedule", "requests_before"),
  phases: recorded("rr/schedule", "phases").split(","),
  predicted: recorded("rr/schedule", "fits_predicted").split(","),
  message: recorded("rr/schedule", "failed_scheduling"),
  usageCpu: recorded("rr/schedule", "usage_cpu"),
  allocatable: recorded("rr/env", "allocatable"),
} as const;

export const K8S_VERSION = RECORDED.images[0]!.version;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_800,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  stillAtMs: 4_900,
};
