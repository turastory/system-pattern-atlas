/**
 * Write-through as recorded runs (research/verify/write-through, copied to recordedRuns.ts).
 * Local runs on one machine with postgres:17.12 and redis:7.4 (7.4.12) in Docker. Every run
 * writes 100 times over keys k0..k9, 10 ms apart, and reads the key back through the app's
 * read path (readCached) after each write:
 * - dbOnly: the app updates PostgreSQL only; every read returns the old cached value.
 * - sync: writeThrough, PostgreSQL then SET; every read returns the new value.
 * - oomKeep: from write 61 Redis rejects SET (maxmemory 1, noeviction); the old values stay.
 * - oomDelete: the same, but a failed SET deletes the key, so reads go to PostgreSQL.
 * - bypassTtl: SET with a 1000 ms TTL; another writer updates PostgreSQL directly and the
 *   cached values stay old until they expire.
 *
 * Thumbnail scenario (the "sync" run, its first 20 writes, lanes app, PostgreSQL and Redis):
 * - Each write lands in PostgreSQL and then in Redis.
 * - Every read after a write returns the value just written.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/write-through/recordedRuns";

export type SceneId = "dbOnly" | "sync" | "oomKeep" | "oomDelete" | "bypassTtl";
export type LaneId = "app" | "pg" | "redis";
export type MarkTone = "on" | "fail" | "block" | "probe";

export const RUN: Record<SceneId, string> = {
  dbOnly: "wt/db-only",
  sync: "wt/sync",
  oomKeep: "wt/oom-keep",
  oomDelete: "wt/oom-delete",
  bypassTtl: "wt/bypass-ttl",
};

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and node and value when given). */
export function recorded(run: string, metric: string, node?: string, value?: string): RecordedRow {
  const found = runRows(run).find(
    (row) =>
      row.metric === metric &&
      (node === undefined || row.node === node) &&
      (value === undefined || row.value === value),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node ?? ""} ${value ?? ""}`);
  return found;
}

/** A tick on a lane at run time `at` (ms from the scene start). */
export interface Tick {
  readonly lane: LaneId;
  readonly at: number;
  readonly tone: MarkTone;
}

/** A labelled event on a lane: a config change, a write from elsewhere, an expiry. */
export interface Flag {
  readonly lane: LaneId;
  readonly at: number;
  readonly text: string;
  readonly tone: MarkTone;
}

/** A stretch on a lane where the cache holds values older than PostgreSQL. */
export interface StaleSpan {
  readonly lane: LaneId;
  readonly from: number;
  readonly to: number;
}

export interface WriteRun {
  readonly id: SceneId;
  readonly run: string;
  readonly ticks: readonly Tick[];
  readonly flags: readonly Flag[];
  readonly spans: readonly StaleSpan[];
  /** Run time of every write, for the counter. */
  readonly writes: readonly number[];
  /** Run time of every read that returned an older value than the one just written. */
  readonly staleReads: readonly number[];
  readonly endMs: number;
  /** Whether reads end up seeing what PostgreSQL holds. */
  readonly outcome: "fresh" | "stale";
  /**
   * The number the outcome line quotes: stale reads (dbOnly), writes (sync), keys left stale
   * (oomKeep), stale reads (oomDelete), the longest stale stretch in ms (bypassTtl).
   */
  readonly outcomeValue: number;
}

/** The scene starts this long before the first write. */
const LEAD_MS = 80;

/** Cache outcome of a write row ("k1=v61 cache=stale"). */
export function cacheOf(row: RecordedRow): string {
  return /cache=(\w+)/.exec(row.note)?.[1] ?? "";
}

/** Redis tick tone for one write: blue when set, amber when deleted, red when left old. */
export function redisTone(cache: string): MarkTone {
  if (cache === "set") return "probe";
  if (cache === "deleted") return "block";
  return "fail";
}

function writeRun(id: SceneId): WriteRun {
  const run = RUN[id];
  const rows = runRows(run);
  const writeRows = rows.filter((row) => row.metric === "write");
  const t0 = (writeRows[0]?.tMs ?? 0) - LEAD_MS;
  const at = (row: RecordedRow) => row.tMs - t0;
  const ticks: Tick[] = [];
  for (const row of writeRows) {
    ticks.push({ lane: "app", at: at(row), tone: "on" });
    ticks.push({ lane: "pg", at: at(row), tone: "on" });
    if (cacheOf(row) !== "untouched")
      ticks.push({ lane: "redis", at: at(row), tone: redisTone(cacheOf(row)) });
  }
  const staleReads = rows.filter((row) => row.metric === "read" && row.value === "stale").map(at);
  for (const read of staleReads) ticks.push({ lane: "redis", at: read, tone: "fail" });
  const flags: Flag[] = [];
  const spans: StaleSpan[] = [];
  const lastWrite = at(writeRows[writeRows.length - 1]!);
  let endMs = lastWrite + 160;
  const oom = rows.find((row) => row.metric === "event" && row.value === "maxmemory 1");
  if (oom) flags.push({ lane: "redis", at: at(oom), text: "maxmemory 1", tone: "fail" });
  if (id === "bypassTtl") {
    const bypass = recorded(run, "event", "pg", "bypass");
    const fresh = rows.filter((row) => row.metric === "fresh_again");
    const last = fresh[fresh.length - 1]!;
    flags.push({ lane: "pg", at: at(bypass), text: "UPDATE", tone: "block" });
    spans.push({ lane: "redis", from: at(bypass), to: at(last) });
    for (const row of fresh) ticks.push({ lane: "redis", at: at(row), tone: "probe" });
    flags.push({ lane: "redis", at: at(last), text: "TTL", tone: "probe" });
    endMs = at(last) + 160;
  }
  if (id === "oomKeep") {
    const firstStale = staleReads[0] ?? lastWrite;
    spans.push({ lane: "redis", from: firstStale, to: endMs });
  }
  const outcome = id === "dbOnly" || id === "oomKeep" ? "stale" : "fresh";
  const outcomeValue =
    id === "sync"
      ? writeRows.length
      : id === "oomKeep"
        ? Number(recorded(run, "stale_keys", "redis").value)
        : id === "bypassTtl"
          ? staleUpToMs(run)
          : staleReads.length;
  return {
    outcomeValue,
    id,
    run,
    ticks,
    flags,
    spans,
    writes: writeRows.map(at),
    staleReads,
    endMs,
    outcome,
  };
}

/** The longest stale stretch of the bypass run ("stale up to 1035 ms"). */
export function staleUpToMs(run: string): number {
  const row = runRows(run).find(
    (item) => item.metric === "summary" && item.value.startsWith("stale up to"),
  );
  return Number(/(\d+) ms/.exec(row?.value ?? "")?.[1] ?? Number.NaN);
}

export const WRITE_RUNS: Record<SceneId, WriteRun> = {
  dbOnly: writeRun("dbOnly"),
  sync: writeRun("sync"),
  oomKeep: writeRun("oomKeep"),
  oomDelete: writeRun("oomDelete"),
  bypassTtl: writeRun("bypassTtl"),
};

/** How many of `times` are at or before `now`. */
export function countUntil(times: readonly number[], now: number): number {
  let count = 0;
  for (const time of times) if (time <= now) count++;
  return count;
}

/** The recorded p50 write latency of a run, e.g. "4.87". */
export function p50(run: string): string {
  return recorded(run, "summary", "app").value.replace(/^p50 | ms$/g, "");
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

export function runTimeAt(
  scene: WriteRun,
  elapsed: number,
  playMs: number = SCENE_TIMING.playMs,
): number {
  return Math.min(1, elapsed / playMs) * scene.endMs;
}

export const THUMBNAIL_SCENE: SceneId = "sync";
/** The thumbnail shows the first 20 writes of the sync run. */
export const THUMBNAIL_END_MS = (WRITE_RUNS.sync.writes[19] ?? 0) + 40;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every write in both stores. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
