/**
 * Canary release as recorded runs (research/verify/canary-release, copied to recordedRuns.ts).
 * Local runs on one machine: every container shares a colima VM (4 vCPUs) on a 14-core host.
 * Stable (v1, 1% injected 500s) and canary (v2) app containers behind nginx
 * (snippets/canary-release/nginx.conf, split_clients on X-User-Id); 400 req/s from 5,000 users.
 * The controller runs snippets/canary-release Judge every 2 s over everything the canary
 * answered (at least 50 requests, error rate at most 3%) and rolls back on the first Rollback.
 * - cr/full: every user on a bad v2 (5% errors).
 * - cr/detect-<p>-r<i>: the bad v2 on p% of users, five repetitions.
 * - cr/healthy-<p>-r<i>: a v2 as good as v1, five repetitions.
 * - cr/sticky-*: 5% by user id or per request, 500 users, no rollback.
 * - cr/latency-*: v2 150 ms slower, with and without a p99 rule.
 * - cr/parity: which of u1..u2000 nginx sent to the canary at 5%.
 *
 * Thumbnail scenario (stage.ts THUMB_*, the cr/detect-5-r1 run):
 * - Most requests go to stable; a thin stream goes to the canary.
 * - Red errors appear on the canary; at the recorded check the stream to it stops.
 * - The viewer should notice only a small share ever reached the bad version.
 */
import { RECORDED } from "@/entities/pattern/catalog/canary-release/recordedRuns";

export type SceneId = "full" | "canary" | "sticky" | "latency" | "noise";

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

export interface CanaryRun {
  readonly run: string;
  readonly requests: number;
  /** ms of the first Rollback, or null when the check never rolled back. */
  readonly rollbackMs: number | null;
  readonly canaryRequests: number;
  readonly canaryErrors: number;
  readonly canaryUsers: number;
  readonly canaryErrorUsers: number;
  /** Canary answers and failures per second by send time. */
  readonly perSecond: readonly number[];
  readonly errorsPerSecond: readonly number[];
}

export function canaryRun(run: string): CanaryRun {
  const rollback = recorded(run, "rollback_ms");
  return {
    run,
    requests: num(run, "requests"),
    rollbackMs: rollback === "none" ? null : Number(rollback),
    canaryRequests: num(run, "canary_requests"),
    canaryErrors: num(run, "canary_errors"),
    canaryUsers: num(run, "canary_users"),
    canaryErrorUsers: num(run, "canary_error_users"),
    perSecond: list(run, "bucket_canary"),
    errorsPerSecond: list(run, "bucket_canary_errors"),
  };
}

export const SHARES = [1, 5, 25] as const;
export const REPS = 5;
export const FULL = canaryRun("cr/full");
/** The first repetition at each share, drawn in the canary chapter. */
export const FIRST: Record<(typeof SHARES)[number], CanaryRun> = {
  1: canaryRun("cr/detect-1-r1"),
  5: canaryRun("cr/detect-5-r1"),
  25: canaryRun("cr/detect-25-r1"),
};
const reps = (kind: "detect" | "healthy", share: number) =>
  Array.from({ length: REPS }, (_, i) => canaryRun(`cr/${kind}-${share}-r${i + 1}`));
export const DETECT = SHARES.map((share) => ({ share, runs: reps("detect", share) }));
export const HEALTHY = ([1, 25] as const).map((share) => ({ share, runs: reps("healthy", share) }));
/** The healthy runs lasted 40 s (run.mjs). */
export const HEALTHY_MS = 40_000;

export interface StickyRun {
  readonly key: "user" | "request";
  readonly requests: number;
  readonly users: number;
  readonly canaryRequests: number;
  readonly usersOnCanary: number;
  readonly usersOnBoth: number;
  readonly usersWithCanaryError: number;
}

const sticky = (key: "user" | "request"): StickyRun => ({
  key,
  requests: num(`cr/sticky-${key}`, "requests"),
  users: num(`cr/sticky-${key}`, "users"),
  canaryRequests: num(`cr/sticky-${key}`, "canary_requests"),
  usersOnCanary: num(`cr/sticky-${key}`, "users_on_canary"),
  usersOnBoth: num(`cr/sticky-${key}`, "users_on_both"),
  usersWithCanaryError: num(`cr/sticky-${key}`, "users_with_canary_error"),
});

export const STICKY = [sticky("user"), sticky("request")] as const;

export interface LatencyRun extends CanaryRun {
  readonly canaryP99Ms: number;
  readonly stableP99Ms: number;
}

const latency = (run: string): LatencyRun => ({
  ...canaryRun(run),
  canaryP99Ms: num(run, "canary_p99_ms"),
  stableP99Ms: num(run, "stable_p99_ms"),
});

export const LATENCY = [latency("cr/latency-err"), latency("cr/latency-p99")] as const;

/** User ids of u1..u2000 that nginx sent to the canary with 5% (split.ts must agree). */
export const PARITY = recorded("cr/parity", "canary_users").split(",");
export const PARITY_USERS = 2_000;

export const RULE = { minRequests: 50, maxErrorRate: 0.03, maxP99Ms: 100, evalMs: 2_000 } as const;
export const HOST_CORES = num("cr/env", "cores");
export const VM_CPUS = Number(recorded("cr/env", "docker_vm").split(" ")[0]);
export const PARAMS = recorded("cr/env", "params");
export const NGINX_VERSION = recorded("cr/nginx-check", "nginx_version").replace(
  "nginx version: nginx/",
  "",
);
export const ZERO_PERCENT = recorded("cr/nginx-check", "nginx_t_zero");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, canary rolled back. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
