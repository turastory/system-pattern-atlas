/**
 * Horizontal and vertical scaling as recorded runs (research/verify/horizontal-scaling, copied to
 * recordedRuns.ts). Local runs on one machine: a colima VM with 4 vCPUs on a 14-core host. Each
 * app instance (snippets/horizontal-scaling Server, 100,000 SHA-256 rounds per /work) is pinned
 * to its own vCPU; nginx (snippets/horizontal-scaling/nginx.conf), the load generator and one
 * postgres:17.12 share vCPU 0. 16 closed-loop clients, median of three 8 s windows.
 * - hs/vertical-*: one instance on 1, 2 and 3 vCPUs.
 * - hs/scale-*: 1, 2 and 3 instances on one vCPU each.
 * - hs/shared-*: the same with one PostgreSQL query per request.
 * - hs/fit-*: usl.ts fitUsl over each series.
 * - hs/session-*: 200 clients log in once and call /me 10 times.
 *
 * Thumbnail scenario (stage.ts THUMB_RPS, the hs/scale rows):
 * - One instance box and a throughput bar.
 * - A second and a third instance appear; the bar grows by about the same step each time.
 * - The viewer should notice throughput grows with the number of instances.
 */
import { RECORDED } from "@/entities/pattern/catalog/horizontal-scaling/recordedRuns";

export type SceneId = "vertical" | "scale" | "shared" | "usl" | "session";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
export const list = (run: string, metric: string) => {
  const value = recorded(run, metric);
  return value === "" ? [] : value.split(",").map(Number);
};

export interface ThroughputRun {
  /** vCPUs of the one instance, or the number of instances. */
  readonly size: number;
  readonly rps: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly byInstance: readonly number[];
}

const throughput = (run: string, size: number): ThroughputRun => ({
  size,
  rps: num(run, "rps"),
  p50Ms: num(run, "p50_ms"),
  p95Ms: num(run, "p95_ms"),
  byInstance: list(run, "by_instance"),
});

export const SIZES = [1, 2, 3] as const;
export const VERTICAL = SIZES.map((n) => throughput(`hs/vertical-${n}cpu`, n));
export const SCALE = SIZES.map((n) => throughput(`hs/scale-${n}`, n));
export const SHARED = SIZES.map((n) => throughput(`hs/shared-${n}`, n));

export interface Fit {
  readonly alpha: number;
  readonly beta: number;
  readonly peak: number;
  readonly measured: readonly number[];
}

const fit = (name: string): Fit => ({
  alpha: num(`hs/fit-${name}`, "alpha"),
  beta: num(`hs/fit-${name}`, "beta"),
  peak: num(`hs/fit-${name}`, "peak_instances"),
  measured: list(`hs/fit-${name}`, "relative_measured"),
});

export const FIT_SCALE = fit("scale");
export const FIT_SHARED = fit("shared");

export const SESSION_NAMES = ["memory-1", "memory-2", "memory-3", "iphash-3", "pg-3"] as const;
export type SessionName = (typeof SESSION_NAMES)[number];

export interface SessionRun {
  readonly name: SessionName;
  readonly ok: number;
  readonly unauthorized: number;
  readonly okByInstance: readonly number[];
}

export const SESSIONS: readonly SessionRun[] = SESSION_NAMES.map((name) => ({
  name,
  ok: num(`hs/session-${name}`, "ok"),
  unauthorized: num(`hs/session-${name}`, "unauthorized"),
  okByInstance: list(`hs/session-${name}`, "ok_by_instance"),
}));

export const HOST_CORES = num("hs/env", "cores");
export const VM_CPUS = Number(recorded("hs/env", "docker_vm").split(" ")[0]);
export const NGINX_CHECK = recorded("hs/nginx-check", "nginx_t");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_400, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, three instances and the tallest bar. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
