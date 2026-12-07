/**
 * Pod disruption budgets as recorded runs (research/verify/pod-disruption-budget, copied to
 * recordedRuns.ts). Local runs on one machine: k3s v1.34.2, one server node (pdb-k3s) and one
 * agent node (pdb-agent) in containers of a colima VM on the host. Deployment web, 3 replicas of
 * gsapp (snippets/graceful-shutdown/deployment.yaml: preStop 5 s, then http.Server.Shutdown), all
 * on pdb-agent, behind a ClusterIP Service; 100 GET/s from the server node, and at 3 s the case
 * disrupts the Pods.
 * - pdb/none: no PDB, kubectl drain pdb-agent.
 * - pdb/max1: pdb.yaml (maxUnavailable 1, AlwaysAllow), the same drain.
 * - pdb/min3: minAvailable 3, drain --timeout=30s.
 * - pdb/stuck-default, pdb/stuck-always: Pods never Ready, minAvailable 2, with the default
 *   unhealthyPodEvictionPolicy (IfHealthyBudget) or AlwaysAllow; drain --timeout=30s.
 * - pdb/delete: pdb.yaml, kubectl delete pod -l app=web.
 * - pdb/nodefail: pdb.yaml, the agent's container killed; Pods tolerate the unreachable node 20 s.
 *
 * Thumbnail scenario (stage.ts THUMB, pdb/max1):
 * - Three Pods run on one node; a drain starts.
 * - One Pod leaves and a new one starts on the other node; the next evictions get 429 until it is
 *   Ready, then the next Pod moves.
 * - The viewer should notice the Ready Pods never drop below two.
 */
import { RECORDED } from "@/entities/pattern/catalog/pod-disruption-budget/recordedRuns";

export type SceneId = "none" | "budget" | "zero" | "unhealthy" | "involuntary";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
const num = (run: string, metric: string) => Number(recorded(run, metric));
const has = (run: string, metric: string) =>
  RECORDED.rows.some((row) => row.run === run && row.metric === metric);
const list = (run: string, metric: string) => {
  const value = has(run, metric) ? recorded(run, metric) : "";
  return value === "" ? [] : value.split(",").map(Number);
};
/** "refused:213,timeout:105" as a record. */
const kinds = (run: string): Record<string, number> =>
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

export interface PdbStatus {
  /** ms from the action. */
  readonly at: number;
  readonly healthy: number;
  readonly desired: number;
  readonly allowed: number;
}

export interface DisruptionRun {
  readonly run: string;
  readonly requests: number;
  /** Failed requests other than timeouts. */
  readonly errors: number;
  readonly timeouts: number;
  readonly errorKinds: Record<string, number>;
  /** When the drain, delete or node kill happened, ms from the start of the load. */
  readonly actionMs: number;
  /** kubectl drain: exit status, how long it ran, and each 429 (ms from the drain). */
  readonly drain?: {
    readonly rc: number;
    readonly tookMs: number;
    readonly refused: readonly number[];
    readonly evicted: readonly number[];
    readonly lastLine: string;
  };
  readonly status: readonly PdbStatus[];
  /** Status lines whose disruptionsAllowed differed from budget.ts disruptionsAllowed. */
  readonly mismatches?: number;
  readonly minReady: number;
  readonly zeroReadyMs?: number;
  readonly readyAgainMs?: number;
  readonly ok: readonly number[];
  readonly failed: readonly number[];
  readonly timedOut: readonly number[];
  readonly readyAgent: readonly number[];
  readonly readyServer: readonly number[];
  readonly unready: readonly number[];
  readonly terminating: readonly number[];
}

const maybe = (run: string, metric: string) =>
  has(run, metric) && recorded(run, metric) !== "" ? num(run, metric) : undefined;

export function disruptionRun(run: string): DisruptionRun {
  const errorKinds = kinds(run);
  const timeouts = errorKinds.timeout ?? 0;
  const status = has(run, "status")
    ? recorded(run, "status")
        .split(" | ")
        .map((entry) => {
          const [at = "0", ...rest] = entry.split(" ");
          const kv = Object.fromEntries(rest.map((pair) => pair.split("=")));
          return {
            at: Number(at),
            healthy: Number(kv.h),
            desired: Number(kv.d),
            allowed: Number(kv.a),
          };
        })
    : [];
  return {
    run,
    requests: num(run, "requests"),
    errors: num(run, "errors") - timeouts,
    timeouts,
    errorKinds,
    actionMs: num(run, "action_ms"),
    drain: has(run, "rc")
      ? {
          rc: num(run, "rc"),
          tookMs: num(run, "took_ms"),
          refused: list(run, "refused_ms"),
          evicted: list(run, "evicted_ms"),
          lastLine: recorded(run, "last_line"),
        }
      : undefined,
    status,
    mismatches: maybe(run, "allowed_mismatches"),
    minReady: num(run, "min_ready"),
    zeroReadyMs: maybe(run, "first_zero_ready_ms"),
    readyAgainMs: maybe(run, "ready_again_ms"),
    ok: list(run, "bucket_ok"),
    failed: list(run, "bucket_errors"),
    timedOut: list(run, "bucket_timeouts"),
    readyAgent: list(run, "bucket_ready_agent"),
    readyServer: list(run, "bucket_ready_server"),
    unready: list(run, "bucket_unready"),
    terminating: list(run, "bucket_terminating"),
  };
}

export const NONE = disruptionRun("pdb/none");
export const MAX1 = disruptionRun("pdb/max1");
export const MIN3 = disruptionRun("pdb/min3");
export const STUCK = {
  ifHealthy: disruptionRun("pdb/stuck-default"),
  always: disruptionRun("pdb/stuck-always"),
} as const;
export const DELETE = disruptionRun("pdb/delete");
export const NODEFAIL = disruptionRun("pdb/nodefail");

/** Timeouts sent before the action: they happened with nothing disrupted. */
export function timeoutsBefore(run: DisruptionRun): number {
  const last = Math.floor(run.actionMs / BUCKET_MS);
  return run.timedOut.slice(0, last).reduce((sum, n) => sum + n, 0);
}

export const K8S_VERSION = RECORDED.images[0]!.version;
export const HOST_CORES = num("pdb/env", "cores");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_800,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the drain done, three Pods Ready on the other node. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
