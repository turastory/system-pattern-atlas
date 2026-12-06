/**
 * Read-through as recorded runs (research/verify/read-through, copied to recordedRuns.ts). Local
 * runs on one machine: the cache is snippets/read-through/readThrough.ts in the client process,
 * and its loader reads postgres:17.12 in Docker. Product 7 costs 1007 until W raises it to 1107.
 * - load: the same 600 gets as the cache-aside fill run; hit ratio per 50 gets.
 * - noCoalesce: 50 concurrent gets of one cold key with coalescing off; 50 loads.
 * - coalesce: the same with coalescing on; 1 load, 49 gets wait for it.
 * - bypass: W changes the database around the cache; R gets 1007 until expireAfterWrite (2 s).
 * - refresh: the same with expireAfterWrite 3 s and refreshAfterWrite 1 s; a get past 1 s returns
 *   1007 and reloads.
 *
 * Thumbnail scenario (the coalesce run): 50 gets of a cold key arrive at once; one row becomes a
 * database query and the other 49 wait on it as dashed lines, and the counter stays at 1.
 */
import {
  readTone,
  valueSpans,
  type BarsRun,
  type BurstRun,
  type CacheRun,
  type LanesRun,
  type Mark,
} from "@/entities/pattern/catalog/cache-aside/stage";
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/read-through/recordedRuns";

export type SceneId = "load" | "noCoalesce" | "coalesce" | "bypass" | "refresh";

export const RUN: Record<SceneId, string> = {
  load: "rt/load",
  noCoalesce: "rt/no-coalesce",
  coalesce: "rt/coalesce",
  bypass: "rt/bypass",
  refresh: "rt/refresh",
};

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

const NEW = "1107";

/** expireAfterWrite of the bypass and refresh runs (run.mjs). */
export const EXPIRE_MS: Record<"bypass" | "refresh", number> = { bypass: 2000, refresh: 3000 };

function loadRun(): BarsRun {
  const run = RUN.load;
  return {
    kind: "bars",
    run,
    ratios: runRows(run)
      .filter((row) => row.metric === "hit_ratio")
      .map((row) => Number(row.value)),
    perBar: 50,
    hitP50: recorded(run, "hit_p50_ms").value,
    missP50: recorded(run, "miss_p50_ms").value,
    dbCalls: Number(recorded(run, "db_calls").value),
  };
}

function burstRun(id: "noCoalesce" | "coalesce"): BurstRun {
  const run = RUN[id];
  const loads = runRows(run)
    .filter((row) => row.metric === "load")
    .map((row) => ({ kind: "load" as const, from: row.tMs, to: Number(row.value) }))
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const gets = runRows(run).filter((row) => row.metric === "done");
  const waits = gets
    .filter((row) => row.note === "joined")
    .map((row) => ({ kind: "wait" as const, from: row.tMs, to: Number(row.value) }))
    .sort((a, b) => a.from - b.from);
  return {
    kind: "burst",
    run,
    rows: [...loads, ...waits],
    endMs: Math.max(...gets.map((row) => Number(row.value))) + 0.5,
    dbCalls: Number(recorded(run, "db_calls").value),
  };
}

function cacheRun(id: "bypass" | "refresh"): LanesRun {
  const run = RUN[id];
  const update = recorded(run, "update", "W");
  const change = { at: update.tMs, value: NEW };
  const gets = runRows(run).filter((row) => row.metric === "get");
  const endMs = gets[gets.length - 1]!.tMs + 150;
  const firstNew = gets.find((row) => row.value === NEW)!;
  // Each load writes the entry; it expires expireAfterWrite later unless a load replaces it.
  const events: { at: number; value: string | null }[] = [];
  const loads = runRows(run).filter((row) => row.metric === "load");
  loads.forEach((row, index) => {
    events.push({ at: row.tMs, value: row.value });
    const expiry = row.tMs + EXPIRE_MS[id];
    const next = loads[index + 1]?.tMs ?? Infinity;
    if (expiry < next && expiry < endMs) events.push({ at: expiry, value: null });
  });
  const marks: Mark[] = gets.map((row, index) => {
    const outcome = row.note.split(",")[0];
    return {
      lane: "R",
      at: row.tMs,
      tone: outcome === "refresh" ? "block" : readTone(row.value, row.tMs, change),
      text:
        index === 0
          ? `${row.value} miss`
          : outcome === "refresh"
            ? `${row.value} refresh`
            : row === firstNew && outcome === "miss"
              ? `${row.value} miss`
              : row === firstNew
                ? row.value
                : undefined,
    };
  });
  return {
    kind: "lanes",
    run,
    lanes: [
      { id: "R", role: "client" },
      { id: "W", role: "client" },
      { id: "cache", role: "cache" },
      { id: "pg", role: "store" },
    ],
    spans: [
      ...valueSpans("cache", events, endMs, change),
      ...valueSpans(
        "pg",
        [
          { at: 0, value: "1007" },
          { at: update.tMs, value: NEW },
        ],
        endMs,
        change,
      ),
    ],
    marks: [...marks, { lane: "W", at: update.tMs, tone: "on", text: "UPDATE" }],
    endMs,
    staleFrom: update.tMs,
    staleTo: firstNew.tMs,
  };
}

export const READ_THROUGH_RUNS: Record<SceneId, CacheRun> = {
  load: loadRun(),
  noCoalesce: burstRun("noCoalesce"),
  coalesce: burstRun("coalesce"),
  bypass: cacheRun("bypass"),
  refresh: cacheRun("refresh"),
};

/** The card loop: the coalesce run. */
export const THUMBNAIL_SCENE: SceneId = "coalesce";
export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, one query and 49 waits. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
