/**
 * Batching as recorded runs (research/verify/batching, copied to recordedRuns.ts). Local runs on
 * one machine: postgres:17.12 in Docker with default settings, a Node 24 client on the host.
 * - Loading 5000 rows: one INSERT per row with autocommit (rowAutocommit), the same inside one
 *   transaction (rowTx), 100 rows per INSERT (multi), one COPY (copy). Direct connection.
 *   The rtt-* runs repeat them through a proxy that adds about 1 ms each way; *-error runs put
 *   one bad value in row 4000. (Text only.)
 * - Reading by id through the same proxy with snippets/batching/batcher.ts: 100 loads from one
 *   loop with and without the Batcher (nPlusOne), and 1000 loads one every 1 ms with no
 *   Batcher, maxWaitMs 2 and maxWaitMs 10 (window). (window-0, sparse-*: text only.)
 *
 * Thumbnail scenario (the four load runs as bars on one time axis, stage.ts LOAD_MS):
 * - Four bars start together.
 * - COPY and the multi-row INSERT finish almost at once.
 * - The one-row-per-statement bars keep growing for seconds.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/batching/recordedRuns";

export type LoadId = "rowAutocommit" | "rowTx" | "multi" | "copy";
export type SceneId = LoadId | "nPlusOne" | "window";

export const LOADS: readonly LoadId[] = ["rowAutocommit", "rowTx", "multi", "copy"];

export const RUN = {
  rowAutocommit: "bt/row-autocommit",
  rowTx: "bt/row-tx",
  multi: "bt/multi-100",
  copy: "bt/copy",
  rttRowAutocommit: "bt/rtt-row-autocommit",
  rttRowTx: "bt/rtt-row-tx",
  rttMulti: "bt/rtt-multi-100",
  rttCopy: "bt/rtt-copy",
  multiError: "bt/multi-error",
  copyError: "bt/copy-error",
  copyIgnore: "bt/copy-ignore",
  n1Single: "bt/n1-single",
  n1Batch: "bt/n1-batch",
  windowOff: "bt/window-off",
  window0: "bt/window-0",
  window2: "bt/window-2",
  window10: "bt/window-10",
  sparseOff: "bt/sparse-off",
  sparse10: "bt/sparse-10",
} as const;

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and node when given). */
export function recorded(run: string, metric: string, node?: string): RecordedRow {
  const found = runRows(run).find(
    (row) => row.metric === metric && (node === undefined || row.node === node),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node ?? ""}`);
  return found;
}

export const num = (run: string, metric: string, node?: string) =>
  Number(recorded(run, metric, node).value);

export interface LoadRun {
  readonly id: LoadId;
  readonly run: string;
  readonly elapsedMs: number;
  readonly statements: number;
  readonly commits: number;
  readonly walSync: number;
}

export function loadRun(id: LoadId, run: string = RUN[id]): LoadRun {
  return {
    id,
    run,
    elapsedMs: num(run, "elapsed_ms"),
    statements: num(run, "statements"),
    commits: num(run, "commits"),
    walSync: num(run, "wal_sync"),
  };
}

export const LOAD_RUNS: Record<LoadId, LoadRun> = {
  rowAutocommit: loadRun("rowAutocommit"),
  rowTx: loadRun("rowTx"),
  multi: loadRun("multi"),
  copy: loadRun("copy"),
};

/**
 * A query on the client's one connection: when it was queued, when it went out (after the
 * query before it answered), when its answer came back, and how many keys it carried.
 */
export interface Query {
  readonly queued: number;
  readonly start: number;
  readonly to: number;
  readonly size: number;
}

export function queries(run: string): readonly Query[] {
  let previousTo = 0;
  return runRows(run)
    .filter((row) => row.metric === "query")
    .map((row) => {
      const to = Number(row.value);
      const start = Math.max(row.tMs, previousTo);
      previousTo = to;
      return { queued: row.tMs, start, to, size: Number(/size=(\d+)/.exec(row.note)?.[1]) };
    });
}

/** A lane of a request scene: one run's queries, cut at the scene's time axis. */
export interface QueryLane {
  readonly run: string;
  readonly queries: readonly Query[];
  /** All queries of the run, not only the ones drawn. */
  readonly total: number;
  readonly p50Ms: number;
}

function lane(run: string, endMs: number): QueryLane {
  return {
    run,
    queries: queries(run).filter((query) => query.start < endMs),
    total: num(run, "queries"),
    p50Ms: num(run, "p50_ms"),
  };
}

export interface RequestScene {
  readonly id: "nPlusOne" | "window";
  readonly endMs: number;
  readonly lanes: readonly QueryLane[];
}

const N1_END = Math.ceil(num(RUN.n1Single, "elapsed_ms") / 20) * 20 + 20;

export const REQUEST_SCENES: Record<"nPlusOne" | "window", RequestScene> = {
  nPlusOne: {
    id: "nPlusOne",
    endMs: N1_END,
    lanes: [lane(RUN.n1Single, N1_END), lane(RUN.n1Batch, N1_END)],
  },
  window: {
    id: "window",
    endMs: 60,
    lanes: [lane(RUN.windowOff, 60), lane(RUN.window2, 60), lane(RUN.window10, 60)],
  },
};

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every bar complete. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
