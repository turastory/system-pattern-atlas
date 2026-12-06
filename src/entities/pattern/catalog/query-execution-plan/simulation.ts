/**
 * Execution plans as recorded runs (research/verify/query-execution-plan, copied to
 * recordedRuns.ts). Local runs on one machine: postgres:17.12 and mysql:8.4.13 in Docker with
 * default settings, a Node 24 client on the host, plans read with
 * snippets/query-execution-plan/planCheck.ts. orders has 1,000,000 rows, 100 per customer.
 * - qp/explain, qp/analyze: WHERE customer_id = 42 without an index, as EXPLAIN and as
 *   EXPLAIN (ANALYZE, BUFFERS).
 * - qp/index, qp/index-only: the same with an index on customer_id, then reading only it.
 * - qp/sel-*: WHERE status = 'pending' (0.1%), 'cancelled' (4%), 'shipped' (96%).
 * - qp/stale-before, qp/stale-after: a join planned with stale statistics, then after ANALYZE.
 * - my/*: the same table on MySQL 8.4 (InnoDB).
 *
 * Thumbnail scenario (stage.ts THUMB_ROWS, the qp/stale-before Nested Loop):
 * - Two bars start empty: the planner's estimate and the rows that came back.
 * - The estimate stops at 1 row; the actual bar runs on to 100,000.
 * - The viewer should notice the gap between what was planned and what happened.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/query-execution-plan/recordedRuns";

export type SceneId = "explain" | "analyze" | "scans" | "selectivity" | "stats";

export const RUN = {
  explain: "qp/explain",
  analyze: "qp/analyze",
  dml: "qp/dml",
  index: "qp/index",
  indexOnly: "qp/index-only",
  pending: "qp/sel-pending",
  cancelled: "qp/sel-cancelled",
  shipped: "qp/sel-shipped",
  staleBefore: "qp/stale-before",
  staleAfter: "qp/stale-after",
  myNoIndex: "my/no-index",
  myIndex: "my/index",
  myPending: "my/sel-pending",
  myShipped: "my/sel-shipped",
  myShippedScan: "my/sel-shipped-scan",
  snippet: "qp/snippet",
} as const;

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric. */
export function recorded(run: string, metric: string): RecordedRow {
  const found = runRows(run).find((row) => row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found;
}

export const num = (run: string, metric: string) => Number(recorded(run, metric).value);

const field = (note: string, name: string) => new RegExp(`(?:^| )${name}=(\\S*)`).exec(note)?.[1];

/** One plan node as planCheck.ts flattened it; rows are totals over all loops. */
export interface PlanNodeRow {
  readonly nodeType: string;
  readonly depth: number;
  readonly on: string;
  readonly estimatedRows: number;
  readonly loops: number;
  readonly actualRows?: number;
  readonly removedByFilter?: number;
  readonly buffers?: number;
}

export function planNodes(run: string): readonly PlanNodeRow[] {
  return runRows(run)
    .filter((row) => row.metric === "node")
    .map((row) => {
      const actual = field(row.note, "actual");
      return {
        nodeType: row.value,
        depth: Number(field(row.note, "depth")),
        on: field(row.note, "on") ?? "",
        estimatedRows: Number(field(row.note, "est")),
        loops: Number(field(row.note, "loops")),
        ...(actual === undefined
          ? {}
          : {
              actualRows: Number(actual),
              removedByFilter: Number(field(row.note, "removed")),
              buffers: Number(field(row.note, "buffers")),
            }),
      };
    });
}

/** A value printed in the text plan, e.g. planValue(run, /Heap Fetches: (\d+)/). */
export function planValue(run: string, pattern: RegExp): string {
  const found = pattern.exec(recorded(run, "plan").value)?.[1];
  if (found === undefined) throw new Error(`no ${String(pattern)} in ${run}`);
  return found;
}

/** The rows of a MySQL EXPLAIN: access type, index, estimated rows. */
export function mysqlExplain(run: string) {
  const value = recorded(run, "explain").value;
  return {
    type: field(value, "type") ?? "",
    key: field(value, "key") ?? "",
    rows: Number(field(value, "rows")),
  };
}

/** The top iterator of a MySQL EXPLAIN ANALYZE: estimated rows, actual rows and time. */
export function mysqlAnalyze(run: string) {
  const value = recorded(run, "analyze").value;
  const top =
    /-> ([^(]+)\(.*?rows=([\d.e+]+)\) \(actual time=[\d.]+\.\.([\d.]+) rows=([\d.e+]+) loops=(\d+)\)/.exec(
      value,
    );
  if (!top) throw new Error(`no iterator in ${run}`);
  return {
    iterator: top[1]!.trim(),
    estimatedRows: Number(top[2]),
    ms: Number(top[3]),
    actualRows: Number(top[4]),
  };
}

/** Scene 3: the same lookup read three ways. */
export const SCANS = [RUN.analyze, RUN.index, RUN.indexOnly].map((run) => ({
  run,
  node: planNodes(run)[run === RUN.analyze ? 1 : 0]!,
  buffers: planNodes(run)[0]!.buffers ?? 0,
  execMs: num(run, "exec_ms"),
}));

/** Scene 4: one query shape, three values of status. */
export const SELECTIVITY = [RUN.pending, RUN.cancelled, RUN.shipped].map((run) => ({
  run,
  node: planNodes(run)[0]!,
  execMs: num(run, "exec_ms"),
}));

/** Scene 5: the join before and after ANALYZE. */
export const STALE = [RUN.staleBefore, RUN.staleAfter].map((run) => ({
  run,
  nodes: planNodes(run),
  execMs: num(run, "exec_ms"),
}));

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_200, holdMs: 2_800 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both bars drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
