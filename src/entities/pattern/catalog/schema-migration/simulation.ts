/**
 * Schema migration as recorded runs (research/verify/schema-migration, copied to
 * recordedRuns.ts). Local runs on one machine: postgres:17.12 and mysql:8.4.13 in Docker with
 * default settings, a Node 24 client on the host. Times say what this machine did.
 * - sm/ledger-pg, sm/ledger-mysql: snippets/schema-migration/migrate.ts applies V1 to V3; V3's
 *   second statement fails, then V3 is fixed and run again. sm/ledger-checksum: V1 edited.
 * - sm/add-*, sm/alter-type, sm/index*: one DDL at 1,000 ms on orders (1,000,000 rows) while an
 *   open-loop client sends 200 requests a second, half reads and half updates by id.
 * - sm/lock-queue, sm/lock-timeout: the same load and a transaction open from 500 to 3,500 ms;
 *   the ADD COLUMN waits, or gives up after lock_timeout = '200ms' and retries.
 *
 * Thumbnail scenario (stage.ts THUMB_*, the ledger and the sm/lock-timeout attempts):
 * - Three numbered files drop into the ledger one by one: V1, V2, V3.
 * - The ALTER of V3 waits behind a long transaction, gives up at the timeout and tries again
 *   until it goes through.
 * - The viewer should notice files apply in order and a migration waits only briefly at a time.
 */
import { RECORDED } from "@/entities/pattern/catalog/schema-migration/recordedRuns";

export type SceneId = "ledger" | "failure" | "rewrite" | "queue" | "timeout" | "index";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
const tOf = (run: string, metric: string) => {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.tMs;
};

export const ROWS = num("sm/load", "rows");
export const LOAD = recorded("sm/load", "load");
/** The DDL of every load case starts here (run.mjs DDL_AT). */
export const DDL_AT = 1_000;
/** Width of a latency bucket in ms (run.mjs BUCKET). */
export const BUCKET_MS = 100;

export interface DdlRun {
  readonly run: string;
  readonly sql: string;
  readonly result: string;
  readonly isOk: boolean;
  readonly ddlMs: number;
  readonly endMs: number;
  readonly requests: number;
  readonly errors: number;
  readonly over100: number;
  readonly readsOver100: number;
  readonly writesOver100: number;
  readonly maxMs: number;
  /** Slowest read and write due in each 100 ms bucket. */
  readonly readBuckets: readonly number[];
  readonly writeBuckets: readonly number[];
}

export function ddlRun(run: string): DdlRun {
  const result = recorded(run, "result");
  return {
    run,
    sql: recorded(run, "ddl"),
    result,
    isOk: !result.startsWith("ERROR"),
    ddlMs: num(run, "ddl_ms"),
    endMs: tOf(run, "result"),
    requests: num(run, "requests"),
    errors: num(run, "errors"),
    over100: num(run, "over_100ms"),
    readsOver100: num(run, "reads_over_100ms"),
    writesOver100: num(run, "writes_over_100ms"),
    maxMs: num(run, "max_ms"),
    readBuckets: recorded(run, "bucket_max_read_ms").split(",").map(Number),
    writeBuckets: recorded(run, "bucket_max_write_ms").split(",").map(Number),
  };
}

const rewrote = (run: string) => recorded(run, "rewrote_table") === "true";

/** Chapter 3: which ADD COLUMN and type changes rewrote the table. */
export const REWRITE = (
  ["sm/add-column", "sm/add-default", "sm/add-volatile", "sm/alter-type", "sm/add-notnull"] as const
).map((run) => ({ ...ddlRun(run), rewrote: rewrote(run) }));

export const INDEX = {
  plain: ddlRun("sm/index"),
  concurrent: ddlRun("sm/index-concurrent"),
} as const;

/** The long transaction both lock cases run beside the ADD COLUMN. */
export const LONG_TX = {
  beginMs: tOf("sm/lock-queue", "begin"),
  commitMs: tOf("sm/lock-queue", "commit"),
} as const;

export const QUEUE = ddlRun("sm/lock-queue");

export interface Attempt {
  readonly startMs: number;
  readonly endMs: number;
  readonly isOk: boolean;
}

export const TIMEOUT = {
  ...ddlRun("sm/lock-timeout"),
  attempts: recorded("sm/lock-timeout", "attempts")
    .split(",")
    .map((item): Attempt => {
      const [span = "", result = ""] = item.split(":");
      const [start = 0, end = 0] = span.split("-").map(Number);
      return { startMs: start, endMs: end, isOk: result === "ok" };
    }),
} as const;

export interface LedgerRun {
  readonly firstApplied: string;
  readonly firstFailed: string;
  readonly ledgerAfterFailure: string;
  readonly columnsAfterFailure: readonly string[];
  readonly fixedApplied: string;
  readonly fixedFailed: string;
  readonly afterCleanup: string | null;
  readonly ledgerEnd: string;
}

const ledger = (run: string): LedgerRun => {
  const cleanup = RECORDED.rows.find((r) => r.run === run && r.metric === "after_manual_cleanup");
  return {
    firstApplied: recorded(run, "first_applied"),
    firstFailed: recorded(run, "first_failed"),
    ledgerAfterFailure: recorded(run, "ledger_after_failure"),
    columnsAfterFailure: recorded(run, "columns_after_failure").split(","),
    fixedApplied: recorded(run, "fixed_applied"),
    fixedFailed: recorded(run, "fixed_failed"),
    afterCleanup: cleanup?.value ?? null,
    ledgerEnd: recorded(run, "ledger_end"),
  };
};

export const LEDGER = { pg: ledger("sm/ledger-pg"), mysql: ledger("sm/ledger-mysql") } as const;
export const CHECKSUM = recorded("sm/ledger-checksum", "migrate");

export const VERSIONS = {
  pg: RECORDED.images.find((i) => i.run === "sm/ledger-pg")!.version.split(" ")[0]!,
  mysql: RECORDED.images.find((i) => i.run === "sm/ledger-mysql")!.version,
} as const;

/** The psql output of migration.sql, lines joined. */
export const SNIPPET_OUTPUT = recorded("sm/snippet", "snippet_output");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_400,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, V3 applied after its retries. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
