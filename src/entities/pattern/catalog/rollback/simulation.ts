/**
 * Rollback as recorded runs (research/verify/rollback, copied to recordedRuns.ts). Local runs on
 * one machine: k3s v1.34.2 and PostgreSQL 17.12 in containers of a colima VM (4 vCPUs) on a
 * 14-core host. The bad release is v2: while the flag new-checkout is on, 3 of every 10 requests
 * it serves answer 500. The load runs on the node at 200 req/s and its steps run the rollback.
 * - rb/undo-kept: kubectl rollout undo at 3 s, v1 image on the node.
 * - rb/undo-gone: the same after the v1 image was removed; rebuilt from source during the run.
 * - rb/switch: v1 still running; the Service selector moves back to v1 at 3 s.
 * - rb/flag: the flag file turns new-checkout off at 3 s.
 * - rb/data-v1, rb/data-prepare: v2 stores on_hold orders; back to v1 (or v1.5) at 5 s, forward
 *   to v2.1 at 9 s.
 * - rb/migration: v2's migration drops legacy_total; back to v1 at 5 s, the down migration at
 *   7 s, forward to v2.1 at 9 s.
 *
 * Thumbnail scenario (stage.ts THUMB_*, from rb/undo-kept, rb/switch and rb/flag):
 * - Three timelines of failed requests run side by side from the same bad release.
 * - At the same moment each one is rolled back a different way.
 * - The viewer should notice the failures stop at very different times.
 */
import { RECORDED } from "@/entities/pattern/catalog/rollback/recordedRuns";

export type SceneId = "undo" | "artifact" | "switch" | "flag" | "data" | "migration";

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
const pair = (run: string, metric: string) => {
  const [ok = 0, err = 0] = list(run, metric);
  return { ok, err };
};

/** Every bucket series is per 500 ms from the start of the load. */
export const BUCKET_MS = 500;

export interface MethodRun {
  readonly run: string;
  readonly requests: number;
  readonly decisionMs: number;
  readonly errorRateBefore: number;
  readonly errorsAfter: number;
  /** Decision to the last failed request; undefined when errors ran to the end. */
  readonly recoveredAfterMs: number | undefined;
  readonly errorsInLastSecond: number;
  readonly v1: readonly number[];
  readonly v2: readonly number[];
  readonly failed: readonly number[];
}

export function methodRun(run: string): MethodRun {
  const last = num(run, "errors_in_last_second");
  return {
    run,
    requests: num(run, "requests"),
    decisionMs: num(run, "decision_ms"),
    errorRateBefore: num(run, "error_rate_before"),
    errorsAfter: num(run, "errors_after_decision"),
    recoveredAfterMs: last > 0 ? undefined : num(run, "recovered_after_ms"),
    errorsInLastSecond: last,
    v1: list(run, "bucket_v1"),
    v2: list(run, "bucket_v2"),
    failed: list(run, "bucket_errors"),
  };
}

export const UNDO = methodRun("rb/undo-kept");
export const GONE = methodRun("rb/undo-gone");
export const SWITCH = methodRun("rb/switch");
export const FLAG = methodRun("rb/flag");

export const REBUILD = {
  rebuildMs: num("rb/undo-gone", "rebuild_ms"),
  startMs: num("rb/undo-gone", "rebuild_start_ms"),
  importDoneMs: num("rb/undo-gone", "import_done_ms"),
  v1States: recorded("rb/undo-gone", "v1_states").split(","),
  firstV1ReadyMs: Number(recorded("rb/undo-gone", "first_v1_ready_ms") || NaN),
};

export interface DataRun {
  readonly older: "v1" | "v1.5";
  /** v2, back to the older version, forward to v2.1. */
  readonly stepsMs: readonly number[];
  readonly reads: Record<
    "old" | "v2" | "back" | "v21",
    { readonly ok: number; readonly err: number }
  >;
  readonly writes: Record<
    "old" | "v2" | "back" | "v21",
    { readonly ok: number; readonly err: number }
  >;
  readonly statuses: string;
  readonly ok: readonly number[];
  readonly failed: readonly number[];
  readonly readFailed: readonly number[];
}

const phases = ["old", "v2", "back", "v21"] as const;
function dataRun(run: string, older: "v1" | "v1.5"): DataRun {
  return {
    older,
    stepsMs: list(run, "steps_ms"),
    reads: Object.fromEntries(
      phases.map((p) => [p, pair(run, `ok_err_reads_${p}`)]),
    ) as DataRun["reads"],
    writes: Object.fromEntries(
      phases.map((p) => [p, pair(run, `ok_err_writes_${p}`)]),
    ) as DataRun["writes"],
    statuses: recorded(run, "statuses"),
    ok: list(run, "bucket_ok"),
    failed: list(run, "bucket_errors"),
    readFailed: list(run, "bucket_read_errors"),
  };
}

export const DATA = [dataRun("rb/data-v1", "v1"), dataRun("rb/data-prepare", "v1.5")] as const;

const migrationPhases = ["v1", "v2", "back", "after_down", "v21"] as const;
export const MIGRATION = {
  steps: (["up_and_v2", "back_to_v1", "down", "v21"] as const).map((name) => ({
    name,
    atMs: RECORDED.rows.find((r) => r.run === "rb/migration" && r.metric === `step_${name}`)!.tMs,
    out: recorded("rb/migration", `step_${name}`),
  })),
  phases: Object.fromEntries(
    migrationPhases.map((p) => [p, pair("rb/migration", `ok_err_${p}`)]),
  ) as Record<(typeof migrationPhases)[number], { readonly ok: number; readonly err: number }>,
  ok: list("rb/migration", "bucket_ok"),
  failed: list("rb/migration", "bucket_errors"),
};

export const SQL_CHECK = {
  up: recorded("rb/sql-check", "up"),
  downClean: recorded("rb/sql-check", "down_clean"),
  nullAfterDown: recorded("rb/sql-check", "legacy_total_null_after_down"),
  downAfterOnHold: recorded("rb/sql-check", "down_after_on_hold"),
  columnsAfterFailedDown: recorded("rb/sql-check", "columns_after_failed_down"),
};

export const HOST_CORES = num("rb/env", "cores");
export const VM_CPUS = Number(recorded("rb/env", "docker_vm").split(" ")[0]);
export const PG_VERSION = recorded("rb/env", "server_version").split(" ")[0]!;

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
