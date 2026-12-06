/**
 * Expand and contract as recorded runs (research/verify/expand-contract, copied to
 * recordedRuns.ts). Local runs on one machine: one postgres:17.12 primary with a streaming
 * replica in Docker, default settings, a Node 24 client on the host. Four app slots, each running
 * a version from snippets/expand-contract/expandContract.ts, share 200 requests a second.
 * - ec/one-step: RENAME COLUMN at 2 s, then the slots move from v1 to v4 one a second.
 * - ec/phases: expand, v1 to v2, backfill, v2 to v3, a one-second rollback to v2, v3 to v4,
 *   DROP COLUMN name.
 * - ec/early-backfill: the same expand with the backfill run while three slots still run v1.
 * - ec/backfill-<n>: 1,000,000 users backfilled in batches of n ids under v2 updates.
 *
 * Thumbnail scenario (stage.ts THUMB_PHASES, the ec/phases timeline):
 * - A users table with a name column; four app slots run v1.
 * - full_name appears beside name and fills up; the slots move through v2 and v3 to v4.
 * - name disappears. The viewer should notice the old column stays until no slot uses it.
 */
import { RECORDED } from "@/entities/pattern/catalog/expand-contract/recordedRuns";
import type { VersionId } from "@/snippets/expand-contract/expandContract";

export type SceneId = "one-step" | "expand" | "backfill" | "batch" | "migrate" | "contract";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
const rowsOf = (run: string, node: string) =>
  RECORDED.rows.filter((row) => row.run === run && row.node === node);
const pair = (run: string, metric: string) => recorded(run, metric).split(",").map(Number);

/** Width of an error bucket in ms (run.mjs). */
export const BUCKET_MS = 250;
export const SLOTS = 4;

export interface Phase {
  readonly name: string;
  readonly fromMs: number;
  readonly requests: number;
  readonly errors: number;
}

export interface Deploy {
  readonly atMs: number;
  /** Slot index, or null when every slot changed at once. */
  readonly slot: number | null;
  readonly to: VersionId;
}

export interface Migration {
  readonly atMs: number;
  readonly kind: string;
  readonly sql: string;
}

export interface AppRun {
  readonly run: string;
  readonly phases: readonly Phase[];
  readonly deploys: readonly Deploy[];
  readonly migrations: readonly Migration[];
  readonly bucketRequests: readonly number[];
  readonly bucketErrors: readonly number[];
  readonly requests: number;
  readonly errors: number;
  readonly endMs: number;
}

function appRun(run: string): AppRun {
  const phases = rowsOf(run, "apps")
    .filter((row) => row.metric.startsWith("phase_"))
    .map((row) => {
      const [requests = 0, errors = 0] = row.value.split(",").map(Number);
      return { name: row.metric.slice("phase_".length), fromMs: row.tMs, requests, errors };
    });
  const deploys = rowsOf(run, "deploy").map((row) => ({
    atMs: row.tMs,
    slot: row.metric === "all" ? null : Number(row.metric.replace("slot", "")),
    to: row.value as VersionId,
  }));
  const migrations = rowsOf(run, "migration").map((row) => ({
    atMs: row.tMs,
    kind: row.metric,
    sql: row.value,
  }));
  const bucketRequests = recorded(run, "bucket_requests").split(",").map(Number);
  return {
    run,
    phases,
    deploys,
    migrations,
    bucketRequests,
    bucketErrors: recorded(run, "bucket_errors").split(",").map(Number),
    requests: num(run, "requests"),
    errors: num(run, "errors"),
    endMs: bucketRequests.length * BUCKET_MS,
  };
}

/** The version each slot runs at `atMs`. */
export function slotsAt(run: AppRun, atMs: number): VersionId[] {
  const slots: VersionId[] = Array.from({ length: SLOTS }, () => "v1");
  for (const deploy of run.deploys) {
    if (deploy.atMs > atMs) break;
    if (deploy.slot === null) slots.fill(deploy.to);
    else slots[deploy.slot] = deploy.to;
  }
  return slots;
}

export const ONE_STEP = appRun("ec/one-step");
/** Errors per version in the rolling phase of the one-step run, from its note. */
export const ONE_STEP_ROLLING = (() => {
  const note = RECORDED.rows.find(
    (row) => row.run === "ec/one-step" && row.metric === "phase_rolling",
  )!.note;
  const parse = (v: string) => {
    const match = new RegExp(`${v} (\\d+)/(\\d+)`).exec(note);
    return { requests: Number(match?.[1] ?? 0), errors: Number(match?.[2] ?? 0) };
  };
  return { v1: parse("v1"), v4: parse("v4") };
})();
export const PHASES = appRun("ec/phases");
export const EARLY = appRun("ec/early-backfill");

/** Rows with full_name empty and rows where it differs from name. */
export interface Mismatch {
  readonly empty: number;
  readonly differ: number;
}
const mismatch = (run: string, metric: string): Mismatch => {
  const [empty = 0, differ = 0] = pair(run, metric);
  return { empty, differ };
};

const backfillOf = (run: string) => {
  const [batches = 0, rows = 0, ms = 0] = pair(run, "backfill");
  return {
    batches,
    rows,
    ms,
    before: mismatch(run, "before_backfill"),
    after: mismatch(run, "after_backfill"),
  };
};

export const BACKFILL = {
  late: { ...backfillOf("ec/phases"), slots: slotsAt(PHASES, PHASES.phases[2]!.fromMs) },
  early: {
    ...backfillOf("ec/early-backfill"),
    slots: slotsAt(EARLY, EARLY.phases[2]!.fromMs),
    afterRollout: mismatch("ec/early-backfill", "after_rollout"),
  },
} as const;

export const BEFORE_DROP = mismatch("ec/phases", "before_drop");
export const FULL_NAME_EMPTY_END = num("ec/phases", "full_name_empty_end");

export interface BatchRun {
  readonly size: number;
  readonly batches: number;
  readonly totalMs: number;
  readonly maxBatchMs: number;
  readonly updates: number;
  readonly over100: number;
  readonly maxMs: number;
  readonly lagBytes: number;
  readonly lagMs: number;
}

export const BATCHES: readonly BatchRun[] = [1_000, 10_000, 100_000, 1_000_000].map((size) => {
  const run = `ec/backfill-${size}`;
  return {
    size,
    batches: num(run, "batches"),
    totalMs: num(run, "total_ms"),
    maxBatchMs: num(run, "max_batch_ms"),
    updates: num(run, "updates"),
    over100: num(run, "over_100ms"),
    maxMs: num(run, "max_ms"),
    lagBytes: num(run, "max_lag_bytes"),
    lagMs: num(run, "max_replay_lag_ms"),
  };
});
export const REPLICAS = num("ec/backfill-env", "replicas");

export const PG_VERSION = RECORDED.images[0]!.version.split(" ")[0]!;

/** The psql output of rename-column.sql, lines joined. */
export const SNIPPET_OUTPUT = recorded("ec/snippet", "snippet_output");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_500, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_800,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, name dropped and every slot on v4. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
