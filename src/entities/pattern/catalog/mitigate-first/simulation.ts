/**
 * Mitigate-first as recorded runs (research/verify/mitigate-first, copied to recordedRuns.ts).
 * Local runs on one machine: nginx 1.30 and Go 1.26 instances in containers of a colima VM
 * (4 vCPUs) on a 14-core host. Each instance has 4 workers, a queue of 8 and 25 ms of work per
 * request; v2 answers 3 of every 10 requests with 500 while its flag new-checkout is on.
 * - mf/debug-first, mf/rollback, mf/flag-off: 100 req/s for 75 s; v2 at 5 s; at 15 s nothing,
 *   a rollback to v1, or the flag off. The investigation is a fixed 25 s (to 40 s) in every
 *   run; then v2.1 is built from source and traffic moves to it.
 * - mf/drain-light, mf/drain-heavy, mf/upsize-drain: three instances; mf-c alone fails from
 *   5 s; at 15 s it is drained at 150 req/s, at 380 req/s, or at 380 req/s after adding mf-d.
 *
 * Thumbnail scenario (stage.ts THUMB_FAILED, from mf/debug-first and mf/rollback):
 * - Two timelines of failed requests start at the same bad release.
 * - At the same moment one starts investigating and the other rolls back.
 * - The viewer should notice the red stops at once on one lane and runs on until the fix.
 */
import { RECORDED } from "@/entities/pattern/catalog/mitigate-first/recordedRuns";

export type SceneId = "debug" | "rollback" | "generic" | "drain" | "overload" | "forward";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
const num = (run: string, metric: string) => Number(recorded(run, metric));
const list = (run: string, metric: string) => recorded(run, metric).split(",").map(Number);
/** When (ms from the load start) the step `metric` of `run` was logged. */
export function stepAt(run: string, metric: string): number {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded step ${run} ${metric}`);
  return found.tMs;
}

/** Every bucket series is per 500 ms from the start of the load. */
export const BUCKET_MS = 500;

export interface LoadRun {
  readonly run: string;
  readonly ok: readonly number[];
  readonly e500: readonly number[];
  readonly e503: readonly number[];
  readonly other: readonly number[];
  readonly requests: number;
  readonly failed: number;
}

function loadRun(run: string): LoadRun {
  return {
    run,
    ok: list(run, "bucket_ok"),
    e500: list(run, "bucket_500"),
    e503: list(run, "bucket_503"),
    other: list(run, "bucket_other"),
    requests: num(run, "requests"),
    failed: num(run, "failed"),
  };
}

export interface ReleaseRun extends LoadRun {
  readonly releaseMs: number;
  /** When the mitigation took effect; undefined in the debug-first run. */
  readonly mitigatedMs: number | undefined;
  readonly causeFoundMs: number;
  readonly buildMs: number;
  readonly forwardMs: number;
  /** Release to the last failed request. */
  readonly impactMs: number;
  readonly failedAfterRelease: number;
  readonly failedBeforeRespond: number;
  readonly failedRespondToForward: number;
}

function releaseRun(run: string): ReleaseRun {
  const mitigated = num(run, "mitigated_ms");
  return {
    ...loadRun(run),
    releaseMs: stepAt(run, "release_v2"),
    mitigatedMs: mitigated < 0 ? undefined : mitigated,
    causeFoundMs: stepAt(run, "cause_found"),
    buildMs: num(run, "build_ms"),
    forwardMs: num(run, "forward_ms"),
    impactMs: num(run, "impact_ms"),
    failedAfterRelease: num(run, "failed_after_release"),
    failedBeforeRespond: num(run, "failed_release_to_respond"),
    failedRespondToForward: num(run, "failed_respond_to_forward"),
  };
}

export const DEBUG = releaseRun("mf/debug-first");
export const ROLLBACK = releaseRun("mf/rollback");
export const FLAG = releaseRun("mf/flag-off");
/** docker start of v1 until /healthz answered, in the rollback run. */
export const V1_START_MS = stepAt("mf/rollback", "v1_healthy") - 15_000;

export interface DrainRun extends LoadRun {
  readonly rate: number;
  readonly faultMs: number;
  readonly drainedMs: number;
  readonly addedMs: number | undefined;
  readonly decision: readonly string[];
  readonly utilization: number;
  readonly failedBeforeDrain: number;
  readonly failedAfterDrain: number;
  /** Failures a second, 6 s to 15 s (500) and 20 s to 40 s (503). */
  readonly before500PerS: number;
  readonly after503PerS: number;
}

function drainRun(run: string): DrainRun {
  const added = RECORDED.rows.find((row) => row.run === run && row.metric === "added_mf_d");
  return {
    ...loadRun(run),
    rate: num(run, "rate"),
    faultMs: stepAt(run, "mf_c_fails"),
    drainedMs: num(run, "drained_ms"),
    addedMs: added?.tMs,
    decision: JSON.parse(recorded(run, "choose_mitigation")) as string[],
    utilization: Number(/utilization=([\d.]+)/.exec(recorded(run, "drain_check"))![1]),
    failedBeforeDrain: num(run, "failed_fault_to_respond") + num(run, "failed_respond_to_drain"),
    failedAfterDrain: num(run, "failed_after_drain"),
    before500PerS: num(run, "failed_500_per_s_5_15"),
    after503PerS: num(run, "failed_503_per_s_20_40"),
  };
}

export const DRAIN_LIGHT = drainRun("mf/drain-light");
export const DRAIN_HEAVY = drainRun("mf/drain-heavy");
export const UPSIZE = drainRun("mf/upsize-drain");

export const CAPACITY = {
  okPerSecond: num("mf/capacity", "ok_per_second"),
  shedPerSecond: num("mf/capacity", "shed_per_second"),
};
export const HOST_CORES = num("mf/env", "cores");
export const VM_CPUS = Number(recorded("mf/env", "docker_vm").split(" ")[0]);
export const NGINX_VERSION = recorded("mf/env", "nginx_version");
export const GO_VERSION = recorded("mf/env", "go_version");
export const NGINX_CHECK = {
  plain: recorded("mf/nginx-check", "nginx_t"),
  drained: recorded("mf/nginx-check", "nginx_t_drained"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_400,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  get stillAtMs() {
    return this.playMs + 100;
  },
};
