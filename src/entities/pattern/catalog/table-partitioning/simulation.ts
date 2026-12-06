/**
 * Table partitioning as recorded runs (research/verify/table-partitioning, copied to
 * recordedRuns.ts). Local runs on one machine: one postgres:17.12 container in Docker with
 * default settings, a Node 24 client on the host. 3,000,000 events spread over 2026, once in one
 * table (events_flat) and once in a table range-partitioned by month (events). Times say what
 * this machine did.
 * - tp/delete-flat, tp/drop-partition: January removed by DELETE and by DETACH plus DROP.
 * - tp/month-*, tp/nokey-*: count(*) of March and of one device on both tables.
 * - tp/prune-*: plan-time pruning, a generic plan (Subplans Removed), a subquery bound.
 * - tp/unique, tp/missing: the primary key rule, a row past the last partition, a DEFAULT
 *   partition and DETACH CONCURRENTLY.
 *
 * Thumbnail scenario (stage.ts THUMB_ROWS, the tp/load rows per partition):
 * - Twelve month columns stand side by side; a query lights only March.
 * - The January column drops away whole and a new month appears on the right.
 * - The viewer should notice the query reads one column and old data leaves as one piece.
 */
import { RECORDED } from "@/entities/pattern/catalog/table-partitioning/recordedRuns";

export type SceneId = "delete" | "drop" | "prune" | "runtime" | "nokey" | "rules";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
export const list = (run: string, metric: string) => recorded(run, metric).split(",").map(Number);

export const ROWS = num("tp/load", "rows");
export const ROWS_PER_PARTITION = list("tp/load", "rows_per_partition");
export const TOTAL_BYTES = {
  flat: num("tp/load", "total_bytes_flat"),
  partitioned: num("tp/load", "total_bytes_partitioned"),
} as const;

export const DELETE_FLAT = {
  rows: num("tp/delete-flat", "rows_deleted"),
  ms: num("tp/delete-flat", "delete_ms"),
  walBytes: num("tp/delete-flat", "wal_bytes"),
  deadTuples: num("tp/delete-flat", "dead_tuples"),
  bytesBeforeAfter: list("tp/delete-flat", "total_bytes_after_delete"),
  vacuumMs: num("tp/delete-flat", "vacuum_ms"),
  vacuumWalBytes: num("tp/delete-flat", "vacuum_wal_bytes"),
  bytesAfterVacuum: num("tp/delete-flat", "total_bytes_after_vacuum"),
} as const;

export const DROP_PARTITION = {
  rows: num("tp/drop-partition", "rows_removed"),
  detachMs: num("tp/drop-partition", "detach_ms"),
  dropMs: num("tp/drop-partition", "drop_ms"),
  walBytes: num("tp/drop-partition", "wal_bytes"),
  bytesFreed: num("tp/drop-partition", "bytes_freed"),
  deadTuples: num("tp/drop-partition", "dead_tuples"),
} as const;

export interface QueryPair {
  readonly flat: { readonly buffers: number; readonly medianMs: number };
  readonly partitioned: {
    readonly buffers: number;
    readonly medianMs: number;
    readonly scanned: number;
  };
}

const pair = (prefix: string): QueryPair => ({
  flat: {
    buffers: num(`${prefix}-flat`, "buffers"),
    medianMs: num(`${prefix}-flat`, "median_ms"),
  },
  partitioned: {
    buffers: num(`${prefix}-partitioned`, "buffers"),
    medianMs: num(`${prefix}-partitioned`, "median_ms"),
    scanned: num(`${prefix}-partitioned`, "partitions_scanned"),
  },
});

export const MONTH = pair("tp/month");
export const NOKEY = pair("tp/nokey");

/** Partitions the plan-time pruned plan reads (only March). */
export const PLAN_TIME_PARTITIONS = (
  recorded("tp/prune-plan", "plan").match(/ on events_\d{4}_\d{2}/g) ?? []
).length;
export const GENERIC = {
  subplansRemoved: num("tp/prune-generic", "subplans_removed"),
  partitionsInPlan: num("tp/prune-generic", "partitions_in_plan"),
} as const;
export const RUNTIME = {
  neverExecuted: num("tp/prune-runtime", "never_executed"),
} as const;

export const UNIQUE = {
  pkWithoutKey: recorded("tp/unique", "pk_without_key"),
  duplicateFlat: recorded("tp/unique", "duplicate_id_flat"),
  duplicatePartitioned: recorded("tp/unique", "duplicate_id_partitioned"),
  rowsWithId: num("tp/unique", "rows_with_id"),
} as const;

export const MISSING = {
  insertPastLast: recorded("tp/missing", "insert_past_last"),
  insertWithDefault: recorded("tp/missing", "insert_with_default"),
  defaultRows: num("tp/missing", "default_rows"),
  detachWithDefault: recorded("tp/missing", "detach_concurrently_with_default"),
} as const;

/** The psql output of partitioning.sql, lines joined. */
export const SNIPPET_OUTPUT = recorded("tp/snippet", "snippet_output");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_400, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, January gone and a new month on the right. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
