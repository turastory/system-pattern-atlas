/**
 * Horizontal Pod Autoscaler as recorded runs (research/verify/horizontal-pod-autoscaler, copied
 * to recordedRuns.ts). Local runs on one machine: k3s v1.34.2, one server node (hpa-k3s) in a
 * container of a colima VM shared with other containers, the bundled metrics-server
 * (--metric-resolution=15s). Deployment web from snippets/resource-requests-limits/deployment.yaml
 * (requests cpu 200m, limits cpu 500m), HPA web from snippets/horizontal-pod-autoscaler/hpa.yaml
 * (50%, 1 to 8 replicas, scale-down window 60 s). The load runs on the node against the Service:
 * GET /work?ms=10 runs 100,000 SHA-256 rounds, about 5.6 ms of one core by hrapp calib.
 * - hpa/norequest: the Deployment without resources, 10 req/s.
 * - hpa/step: 6 req/s, 16 req/s from 30 s, 6 req/s from 180 s.
 * - hpa/overload: 6 req/s, 40 req/s from 30 s, 6 req/s from 150 s.
 * - hpa/keepalive: 6 req/s, 16 req/s from 30 s, over 8 keep-alive connections opened with 1 Pod.
 *
 * Thumbnail scenario (stage.ts THUMB, hpa/overload):
 * - One Pod serves a light load; the load goes up past what it can serve.
 * - Some seconds later new Pods start and turn Ready, in steps of 2, 4 and 7.
 * - The load drops; the Pods stay for the stabilization window, then fewer remain.
 */
import { RECORDED } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/recordedRuns";

export type SceneId = "formula" | "norequest" | "overload" | "down" | "keepalive";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
const num = (run: string, metric: string) => Number(recorded(run, metric));
const list = (run: string, metric: string) => {
  const value = recorded(run, metric);
  return value === "" ? [] : value.split(",").map(Number);
};
/** "-1602.9:0,3471.8:17" as [ms, value] pairs. */
const pairs = (run: string, metric: string) =>
  recorded(run, metric)
    .split(",")
    .filter(Boolean)
    .map((pair) => pair.split(":").map(Number) as [number, number]);

/** Every bucket series is per 5 s from the start of the load. */
export const BUCKET_MS = 5_000;

export interface HpaStatus {
  /** ms from the load start. */
  readonly at: number;
  readonly current: number;
  readonly desired: number;
  /** averageUtilization in percent, undefined while the HPA has none. */
  readonly utilization?: number;
}

export interface AutoscaleRun {
  readonly run: string;
  /** "0:6,30:25,180:6": from second 0 at 6 req/s, and so on. */
  readonly plan: readonly { readonly fromMs: number; readonly rate: number }[];
  readonly requests: number;
  readonly errors: number;
  readonly errorKinds: Record<string, number>;
  readonly sent: readonly number[];
  readonly failed: readonly number[];
  readonly p50: readonly number[];
  readonly p99: readonly number[];
  readonly ready: readonly number[];
  readonly pods: readonly number[];
  readonly topShare: readonly number[];
  readonly unready: readonly number[];
  readonly status: readonly HpaStatus[];
  readonly conditions: readonly string[];
  readonly scaleUpChecks: number;
  readonly scaleUpMismatches: number;
  readonly topMax: readonly (readonly [number, number])[];
  readonly topMean: readonly (readonly [number, number])[];
}

export function autoscaleRun(run: string): AutoscaleRun {
  const errorKinds = Object.fromEntries(
    recorded(run, "error_kinds")
      .split(",")
      .filter(Boolean)
      .map((pair) => {
        const [kind = "", n = "0"] = pair.split(":");
        return [kind, Number(n)];
      }),
  );
  return {
    run,
    plan: recorded(run, "plan")
      .split(",")
      .map((part) => {
        const [from = "0", rate = "0"] = part.split(":");
        return { fromMs: Number(from) * 1000, rate: Number(rate) };
      }),
    requests: num(run, "requests"),
    errors: num(run, "errors"),
    errorKinds,
    sent: list(run, "bucket_sent"),
    failed: list(run, "bucket_failed"),
    p50: list(run, "bucket_p50_ms"),
    p99: list(run, "bucket_p99_ms"),
    ready: list(run, "bucket_ready"),
    pods: list(run, "bucket_pods"),
    topShare: list(run, "bucket_top_pod_share"),
    unready: list(run, "unready_ms"),
    status: recorded(run, "status")
      .split(" | ")
      .map((entry) => {
        const [at = "0", ...rest] = entry.split(" ");
        const kv = Object.fromEntries(rest.map((pair) => pair.split("=")));
        return {
          at: Number(at),
          current: Number(kv.c),
          desired: Number(kv.d),
          utilization: kv.u === "-" ? undefined : Number(kv.u),
        };
      }),
    conditions: recorded(run, "conditions").split(" | "),
    scaleUpChecks: num(run, "scaleup_checks"),
    scaleUpMismatches: num(run, "scaleup_mismatches"),
    topMax: pairs(run, "top_max_milli"),
    topMean: pairs(run, "top_mean_milli"),
  };
}

export const NOREQUEST = autoscaleRun("hpa/norequest");
export const STEP = autoscaleRun("hpa/step");
export const OVERLOAD = autoscaleRun("hpa/overload");
export const KEEPALIVE = autoscaleRun("hpa/keepalive");

/** The desired replicas in effect at `at` (ms from the load start). */
export function desiredAt(run: AutoscaleRun, at: number): number {
  let desired = run.status[0]?.desired ?? 1;
  for (const status of run.status) if (status.at <= at) desired = status.desired || desired;
  return desired;
}

/** The first status after `fromMs` whose desired replicas differ from `than`. */
export function firstChange(run: AutoscaleRun, fromMs: number, than: number) {
  return run.status.find((status) => status.at >= fromMs && status.desired !== than);
}

/** Largest p99 (ms) among the buckets from `fromMs` to `toMs`. */
export function peakP99(run: AutoscaleRun, fromMs: number, toMs: number): number {
  const from = Math.floor(fromMs / BUCKET_MS);
  const to = Math.ceil(toMs / BUCKET_MS);
  return Math.max(...run.p99.slice(from, to));
}

/** The first bucket end from `fromMs` on with at least `n` Ready Pods, in ms. */
export function readyBy(run: AutoscaleRun, fromMs: number, n: number): number | undefined {
  const index = run.ready.findIndex((r, i) => (i + 1) * BUCKET_MS > fromMs && r >= n);
  return index < 0 ? undefined : (index + 1) * BUCKET_MS;
}

const upMs = (run: AutoscaleRun) => run.plan[1]!.fromMs;
const downMs = (run: AutoscaleRun) => run.plan[2]?.fromMs ?? run.sent.length * BUCKET_MS;

/** The most replicas the HPA asked for while the load was up. */
export function peakDesired(run: AutoscaleRun): number {
  return Math.max(
    ...run.status.filter((s) => s.at >= upMs(run) && s.at < downMs(run)).map((s) => s.desired),
  );
}

/** Moments the scenes mark, ms from the load start. */
export const MARKS = {
  stepUp: upMs(STEP),
  stepDown: downMs(STEP),
  firstScale: firstChange(STEP, upMs(STEP), 1)!,
  allReady: readyBy(STEP, upMs(STEP), peakDesired(STEP))!,
  scaleDown: STEP.status.find((s) => s.at >= downMs(STEP) && s.desired < peakDesired(STEP))!,
  overloadUp: upMs(OVERLOAD),
  overloadDown: downMs(OVERLOAD),
  overloadPeak: OVERLOAD.status.find((s) => s.desired === peakDesired(OVERLOAD))!,
  keepUp: upMs(KEEPALIVE),
  keepScale: firstChange(KEEPALIVE, upMs(KEEPALIVE), 1)!,
};

export const K8S_VERSION = RECORDED.images[0]!.version;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_500, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 5_200,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the peak, with the most Pods Ready. */
  stillAtMs: 2_600,
};
