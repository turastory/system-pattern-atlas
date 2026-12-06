/**
 * Sharding as recorded runs (research/verify/sharding, copied to recordedRuns.ts). Local runs on
 * one machine: five postgres:17.12 containers in Docker with default settings as shards, a Node 24
 * client on the host routing with snippets/sharding/router.ts. Every shard shares the host, so the
 * times say what this machine did.
 * - sh/range-*, sh/hash-*: 200,000 users by id range and by hash of the id, then 20,000 new ids.
 * - sh/hot-tenant: 40,000 orders sharded by tenant, 40% of them from tenant t-1.
 * - sh/query-*, sh/slow-shard-*: one-shard and all-shard queries, then with shard 2 sleeping 20 ms.
 * - sh/reshard-*: four shards to five with hash mod N, a hash ring and 64 logical shards.
 * - sh/snippet: snippets/sharding/sharding.sql on a coordinator with postgres_fdw partitions.
 *
 * Thumbnail scenario (stage.ts THUMB_BEFORE and THUMB_AFTER, the reshard-ring rows):
 * - Four shard columns fill with rows to about 50,000 each.
 * - A fifth column (blue) appears and the top of every old column moves into it.
 * - The viewer should notice each old shard gives up only a slice, about a fifth in all.
 */
import { RECORDED } from "@/entities/pattern/catalog/sharding/recordedRuns";

export type SceneId = "range" | "hash" | "scatter" | "reshard" | "logical";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
export const list = (run: string, metric: string) => recorded(run, metric).split(",").map(Number);

export const USERS = 200_000;
export const NEW_USERS = 20_000;

export interface Distribution {
  readonly rows: readonly number[];
  readonly newWrites: readonly number[];
  readonly newMaxOverMean: number;
}

const distribution = (name: "range" | "hash"): Distribution => ({
  rows: list(`sh/${name}-load`, "rows_per_shard"),
  newWrites: list(`sh/${name}-new-users`, "writes_per_shard"),
  newMaxOverMean: num(`sh/${name}-new-users`, "max_over_mean"),
});

export const RANGE = distribution("range");
export const HASH = distribution("hash");

export const HOT_TENANT = {
  writes: list("sh/hot-tenant", "writes_per_shard"),
  maxOverMean: num("sh/hot-tenant", "max_over_mean"),
  shard: num("sh/hot-tenant", "hot_tenant_shard"),
  orders: num("sh/hot-tenant", "hot_tenant_orders"),
} as const;

export const QUERY_NAMES = ["by-id", "by-email", "tenant-newest", "all-newest"] as const;
export type QueryName = (typeof QUERY_NAMES)[number];

export interface QueryRun {
  readonly name: QueryName;
  readonly shardsAsked: number;
  readonly rowsFetched: number;
  readonly rowsKept: number;
  readonly medianMs: number;
  readonly p95Ms: number;
}

const queries = (prefix: string): readonly QueryRun[] =>
  QUERY_NAMES.map((name) => {
    const run = `${prefix}-${name}`;
    return {
      name,
      shardsAsked: num(run, "shards_asked"),
      rowsFetched: num(run, "rows_fetched"),
      rowsKept: num(run, "rows_kept"),
      medianMs: num(run, "median_ms"),
      p95Ms: num(run, "p95_ms"),
    };
  });

export const QUERIES = queries("sh/query");
export const SLOW_QUERIES = queries("sh/slow-shard");

export const RESHARD_NAMES = ["modulo", "ring", "logical"] as const;

export interface ReshardRun {
  readonly name: (typeof RESHARD_NAMES)[number];
  readonly before: readonly number[];
  readonly after: readonly number[];
  readonly moved: number;
  readonly movedFraction: number;
  readonly moveMs: number;
}

export const RESHARD: readonly ReshardRun[] = RESHARD_NAMES.map((name) => {
  const run = `sh/reshard-${name}`;
  return {
    name,
    before: list(run, "rows_before"),
    after: list(run, "rows_after"),
    moved: num(run, "moved_rows"),
    movedFraction: num(run, "moved_fraction"),
    moveMs: num(run, "move_ms"),
  };
});

export const LOGICAL_MOVED = num("sh/reshard-logical", "logical_moved");

/** The psql output of sharding.sql, lines joined. */
export const SNIPPET_OUTPUT = recorded("sh/snippet", "snippet_output");

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_400, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_800,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, five shards after the move. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
