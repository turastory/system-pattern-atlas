/**
 * N+1 queries as recorded runs (research/verify/n-plus-one, copied to recordedRuns.ts). Local
 * runs on one machine: postgres:17.12 in Docker with default settings plus
 * shared_preload_libraries = 'pg_stat_statements', a Node 24 client on the host on one
 * connection, loading posts and their authors with snippets/n-plus-one/postAuthors.ts.
 * - lazy-N: the newest N posts, then one query per post for its author (1 + N queries);
 *   join-100: one JOIN; preload-100: the posts, then one IN query for their authors.
 * - rtt-*: the same through a proxy that adds about 1 ms each way.
 * - stat: lazy-100 after pg_stat_statements_reset(), then pg_stat_statements.
 * - many-*: 20 authors with every post and the author's 600-byte bio, as one JOIN or two
 *   queries.
 *
 * Thumbnail scenario (stage.ts THUMB_QUERIES, the first 60 ms of rtt-lazy-100 and rtt-join-100):
 * - Two lanes start together.
 * - The top lane sends one small query after another (amber) and is still going at the end.
 * - The bottom lane sends one query (blue) and is done after a few ms.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/n-plus-one/recordedRuns";

export type SceneId = "lazy" | "rtt" | "stat" | "join" | "preload";

export const RUN = {
  lazy10: "np/lazy-10",
  lazy100: "np/lazy-100",
  join100: "np/join-100",
  preload100: "np/preload-100",
  rttLazy10: "np/rtt-lazy-10",
  rttLazy100: "np/rtt-lazy-100",
  rttLazy500: "np/rtt-lazy-500",
  rttJoin100: "np/rtt-join-100",
  rttPreload100: "np/rtt-preload-100",
  stat: "np/stat",
  manyJoin: "np/many-join",
  manyPreload: "np/many-preload",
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

/** A query on the client's one connection: when it went out and when its answer came back. */
export interface Query {
  readonly start: number;
  readonly to: number;
  readonly rows: number;
}

export function queries(run: string): readonly Query[] {
  return runRows(run)
    .filter((row) => row.metric === "query")
    .map((row) => ({
      start: row.tMs,
      to: Number(row.value),
      rows: Number(/rows=(\d+)/.exec(row.note)?.[1]),
    }));
}

/** A lane of a query scene: one run's queries, with its totals. */
export interface QueryLane {
  readonly run: string;
  readonly queries: readonly Query[];
  /** All queries of the run, not only the ones recorded or drawn. */
  readonly total: number;
  readonly elapsedMs: number;
}

export function lane(run: string): QueryLane {
  return {
    run,
    queries: queries(run),
    total: num(run, "queries"),
    elapsedMs: num(run, "elapsed_ms"),
  };
}

export interface LaneScene {
  readonly endMs: number;
  readonly lanes: readonly QueryLane[];
}

export const LANE_SCENES: Record<"lazy" | "join" | "preload", LaneScene> = {
  lazy: { endMs: 40, lanes: [lane(RUN.lazy10), lane(RUN.lazy100)] },
  join: { endMs: 30, lanes: [lane(RUN.rttLazy100), lane(RUN.rttJoin100)] },
  preload: { endMs: 12, lanes: [lane(RUN.rttJoin100), lane(RUN.rttPreload100)] },
};

/** The rtt chapter: one bar per page size, all with a query per post. */
export const RTT_BARS = [RUN.rttLazy10, RUN.rttLazy100, RUN.rttLazy500].map((run) => ({
  run,
  posts: Number(/posts=(\d+)/.exec(recorded(run, "elapsed_ms").note)?.[1]),
  queries: num(run, "queries"),
  elapsedMs: num(run, "elapsed_ms"),
}));

/** One pg_stat_statements row after the stat run. */
export interface Statement {
  readonly calls: number;
  readonly meanExecMs: number;
  readonly query: string;
}

export const STATEMENTS: readonly Statement[] = runRows(RUN.stat)
  .filter((row) => row.metric === "pg_stat_statements")
  .map((row) => ({
    calls: Number(row.value),
    meanExecMs: Number(/mean_exec_ms=([\d.]+)/.exec(row.note)?.[1]),
    query: /query=(.*)$/.exec(row.note)?.[1] ?? "",
  }));

/** Bytes received in the has-many runs: one JOIN against two queries. */
export const MANY = {
  join: { bytes: num(RUN.manyJoin, "bytes"), rows: num(RUN.manyJoin, "rows") },
  preload: { bytes: num(RUN.manyPreload, "bytes"), rows: num(RUN.manyPreload, "rows") },
} as const;

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both lanes drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
