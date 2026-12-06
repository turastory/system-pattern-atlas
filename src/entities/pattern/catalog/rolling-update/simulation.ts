/**
 * Rolling updates as recorded runs (research/verify/rolling-update, copied to recordedRuns.ts).
 * Local runs on one machine: k3s v1.34.2 in one container of a colima VM (4 vCPUs) on a 14-core
 * host. Deployment web, 4 replicas of snippets/rolling-update Server (warm-up 2 s, 4 slots, so
 * about 100 req/s per Pod at 40 ms a request) behind a ClusterIP Service; the load runs on the
 * node and applies the v2 Deployment at 3 s.
 * - ru/recreate: strategy Recreate.
 * - ru/s0u1, ru/s1u0, ru/s2u0, ru/s100u0, ru/default: maxSurge/maxUnavailable, 325 req/s.
 * - ru/noready: maxSurge 1, maxUnavailable 0 without the readiness probe.
 * - ru/term-exit, ru/term-drain, ru/term-prestop: 200 POST/s of 300 ms; what the old Pod does at
 *   SIGTERM.
 * - ru/mixed: 100 pairs/s of GET /token, then GET /use?token= with that token.
 * - ru/control: no rollout; another Deployment, not behind the Service, scales 1, 2, 0. It had 30
 *   timeouts without a rollout (6 before the first scaling step), and their cause was not found,
 *   so timeouts are kept apart from the other failures and shown next to them in every run.
 *
 * Thumbnail scenario (stage.ts THUMB_READY, the ru/s1u0 ready Pods):
 * - Four v1 Pods take traffic.
 * - One v2 Pod appears beside them, turns ready, and one v1 Pod leaves; four times over.
 * - The viewer should notice the count of ready Pods never drops below four.
 */
import { RECORDED } from "@/entities/pattern/catalog/rolling-update/recordedRuns";

export type SceneId = "recreate" | "unavailable" | "surge" | "readiness" | "shutdown" | "mixed";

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
/** "503:181,refused:1050" as a record. */
export const kinds = (run: string): Record<string, number> =>
  Object.fromEntries(
    recorded(run, "error_kinds")
      .split(",")
      .filter(Boolean)
      .map((pair) => {
        const [kind = "", n = "0"] = pair.split(":");
        return [kind, Number(n)];
      }),
  );

/** Every bucket series is per 500 ms from the start of the load. */
export const BUCKET_MS = 500;

export interface RollRun {
  readonly run: string;
  readonly requests: number;
  /** Failed requests other than timeouts: an HTTP error status, refused or reset. */
  readonly errors: number;
  readonly timeouts: number;
  readonly errorKinds: Record<string, number>;
  readonly rolloutMs: number;
  readonly tookMs: number;
  readonly maxPods: number;
  readonly minReady: number;
  readonly p99BeforeMs: number;
  readonly p99RolloutMs: number;
  readonly v1: readonly number[];
  readonly v2: readonly number[];
  /** Failures other than timeouts per bucket. */
  readonly failed: readonly number[];
  readonly timedOut: readonly number[];
  readonly readyV1: readonly number[];
  readonly readyV2: readonly number[];
  readonly pods: readonly number[];
  /** Requests running or queued in each v1 Pod when SIGTERM arrived. */
  readonly inFlight: readonly number[];
}

export function rollRun(run: string): RollRun {
  const errorKinds = kinds(run);
  const timeouts = errorKinds.timeout ?? 0;
  const timedOut = list(run, "bucket_timeouts");
  return {
    run,
    requests: num(run, "requests"),
    errors: num(run, "errors") - timeouts,
    timeouts,
    errorKinds,
    rolloutMs: num(run, "rollout_ms"),
    tookMs: num(run, "rollout_took_ms"),
    maxPods: num(run, "max_pods"),
    minReady: num(run, "min_ready"),
    p99BeforeMs: num(run, "p99_before_ms"),
    p99RolloutMs: num(run, "p99_rollout_ms"),
    v1: list(run, "bucket_v1"),
    v2: list(run, "bucket_v2"),
    failed: list(run, "bucket_errors").map((n, i) => n - (timedOut[i] ?? 0)),
    timedOut,
    readyV1: list(run, "bucket_ready_v1"),
    readyV2: list(run, "bucket_ready_v2"),
    pods: list(run, "bucket_pods"),
    inFlight: list(run, "in_flight_at_sigterm"),
  };
}

export const RECREATE = rollRun("ru/recreate");
export const S0U1 = rollRun("ru/s0u1");
export const S1U0 = rollRun("ru/s1u0");
export const S2U0 = rollRun("ru/s2u0");
export const S100U0 = rollRun("ru/s100u0");
export const DEFAULT = rollRun("ru/default");
export const NO_READY = rollRun("ru/noready");
export const TERM = {
  exit: rollRun("ru/term-exit"),
  drain: rollRun("ru/term-drain"),
  prestop: rollRun("ru/term-prestop"),
} as const;

/** The bounds rolloutBounds gave for a run, "maxPods=5 minAvailable=4". */
export function bounds(run: string): { readonly maxPods: number; readonly minAvailable: number } {
  const [, maxPods = "0", minAvailable = "0"] =
    /maxPods=(\d+) minAvailable=(\d+)/.exec(recorded(run, "bounds")) ?? [];
  return { maxPods: Number(maxPods), minAvailable: Number(minAvailable) };
}

const mixedTransport = list("ru/mixed", "bucket_transport");
export const MIXED = {
  pairs: num("ru/mixed", "pairs"),
  failed: num("ru/mixed", "pairs_failed"),
  /** Failed pairs where a call got no HTTP answer, mostly timeouts. */
  transport: num("ru/mixed", "pairs_failed_transport"),
  failedV2ToV1: num("ru/mixed", "pairs_failed_v2_to_v1"),
  mixed: num("ru/mixed", "pairs_mixed"),
  windowMs: num("ru/mixed", "mixed_window_ms"),
  rolloutMs: num("ru/mixed", "rollout_ms"),
  tookMs: num("ru/mixed", "rollout_took_ms"),
  /** Pairs that succeeded, by the version that gave the token. */
  v1: list("ru/mixed", "bucket_v1"),
  v2: list("ru/mixed", "bucket_v2"),
  /** Failed pairs that got an HTTP answer (the 400s). */
  errors: list("ru/mixed", "bucket_errors").map((n, i) => n - (mixedTransport[i] ?? 0)),
  timedOut: mixedTransport,
};

/** ru/control: the same load without a rollout while another Deployment scales. */
export const CONTROL = {
  requests: num("ru/control", "requests"),
  errorKinds: kinds("ru/control"),
  timedOut: list("ru/control", "bucket_timeouts"),
  stepsMs: list("ru/control", "steps_ms"),
};

export const HOST_CORES = num("ru/env", "cores");
export const VM_CPUS = Number(recorded("ru/env", "docker_vm").split(" ")[0]);
export const K8S_VERSION = RECORDED.images[0]!.version;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_400,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, four v2 Pods ready. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
