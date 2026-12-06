/**
 * Cache-aside as recorded runs (research/verify/cache-aside, copied to recordedRuns.ts). Local
 * runs on one machine with redis:7.4 (7.4.12) and postgres:17.12 in Docker; the client is
 * snippets/cache-aside/cacheAside.ts. Product 7 costs 1007 until W raises it to 1107.
 * - fill: 600 reads of 200 keys (Zipf), cold cache; hit ratio per 50 reads.
 * - ttl: W updates the database only; R keeps reading 1007 until the 2 s TTL ends.
 * - deleteFirst: W deletes the key, R misses and caches 1007, then W updates (forced order).
 * - staleSet: W updates then deletes, but R's SET of the 1007 it loaded comes last (forced).
 * - cold: 50 readers miss one cold key at once; 50 database queries.
 * - lease: staleSet with a lease; R1's late SET is refused and R2 caches 1107.
 *
 * Thumbnail scenario (the fill run): bars of the hit ratio per 50 reads grow from 44% to 94%
 * as the cache fills; the database is queried only on misses.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/cache-aside/recordedRuns";
import {
  readTone,
  valueSpans,
  type BarsRun,
  type BurstRun,
  type CacheRun,
  type LanesRun,
  type Mark,
} from "@/entities/pattern/catalog/cache-aside/stage";

export type SceneId = "fill" | "ttl" | "deleteFirst" | "staleSet" | "cold" | "lease";

export const RUN: Record<SceneId, string> = {
  fill: "ca/fill",
  ttl: "ca/ttl",
  deleteFirst: "ca/delete-first",
  staleSet: "ca/stale-set",
  cold: "ca/cold",
  lease: "ca/lease",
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

export const OLD = "1007";
export const NEW = "1107";

const reads = (run: string, nodes: readonly string[]) =>
  runRows(run).filter((row) => nodes.includes(row.node) && row.metric === "read");

function fillRun(): BarsRun {
  const run = RUN.fill;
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

/** Ticks for periodic reads: quiet, except the first read and the first read of the new value. */
function readMarks(
  rows: readonly RecordedRow[],
  lane: string,
  change: { at: number; value: string },
  firstText?: string,
): Mark[] {
  const firstNew = rows.find((row) => row.value === NEW);
  return rows.map((row, index) => ({
    lane,
    at: row.tMs,
    tone: readTone(row.value, row.tMs, change),
    text:
      row === firstNew
        ? `${NEW} ${row.note}`
        : index === 0 && firstText !== undefined
          ? firstText
          : undefined,
  }));
}

/** Cache events from reads: each miss stores what it read; a hit changes nothing. */
function fills(rows: readonly RecordedRow[]) {
  return rows
    .filter((row) => row.note === "miss")
    .map((row) => ({ at: row.tMs, value: row.value as string | null }));
}

function ttlRun(): LanesRun {
  const run = RUN.ttl;
  const update = recorded(run, "update", "W");
  const change = { at: update.tMs, value: NEW };
  const rs = reads(run, ["R"]);
  const endMs = rs[rs.length - 1]!.tMs + 150;
  const firstNew = rs.find((row) => row.value === NEW)!;
  return {
    kind: "lanes",
    run,
    lanes: [
      { id: "R", role: "client" },
      { id: "W", role: "client" },
      { id: "redis", role: "cache" },
      { id: "pg", role: "store" },
    ],
    spans: [
      ...valueSpans("redis", fills(rs), endMs, change),
      ...valueSpans(
        "pg",
        [
          { at: 0, value: OLD },
          { at: update.tMs, value: NEW },
        ],
        endMs,
        change,
      ),
    ],
    marks: [
      ...readMarks(rs, "R", change, `${OLD} miss`),
      { lane: "W", at: update.tMs, tone: "on", text: "UPDATE" },
    ],
    endMs,
    staleFrom: update.tMs,
    staleTo: firstNew.tMs,
  };
}

function deleteFirstRun(): LanesRun {
  const run = RUN.deleteFirst;
  const del = recorded(run, "del", "W");
  const update = recorded(run, "update", "W");
  const change = { at: update.tMs, value: NEW };
  const rs = reads(run, ["R", "R2"]);
  const endMs = rs[rs.length - 1]!.tMs + 150;
  const refill = rs.find((row) => row.node === "R" && row.tMs > del.tMs)!;
  const firstNew = rs.find((row) => row.value === NEW)!;
  const events = [...fills(rs), { at: del.tMs, value: null }].sort((a, b) => a.at - b.at);
  return {
    kind: "lanes",
    run,
    lanes: [
      { id: "R", role: "client" },
      { id: "W", role: "client" },
      { id: "redis", role: "cache" },
      { id: "pg", role: "store" },
    ],
    spans: [
      ...valueSpans("redis", events, endMs, change),
      ...valueSpans(
        "pg",
        [
          { at: 0, value: OLD },
          { at: update.tMs, value: NEW },
        ],
        endMs,
        change,
      ),
    ],
    marks: [
      ...readMarks(rs, "R", change).map((mark) =>
        mark.at === refill.tMs ? { ...mark, text: `${OLD} miss` } : mark,
      ),
      { lane: "W", at: del.tMs, tone: "on", text: "DEL" },
      { lane: "W", at: update.tMs, tone: "on", text: "UPDATE" },
    ],
    endMs,
    staleFrom: update.tMs,
    staleTo: firstNew.tMs,
  };
}

function staleSetRun(): LanesRun {
  const run = RUN.staleSet;
  const select = recorded(run, "select", "R");
  const set = recorded(run, "set", "R");
  const update = recorded(run, "update", "W");
  const del = recorded(run, "del", "W");
  const change = { at: update.tMs, value: NEW };
  const rs = reads(run, ["R2"]);
  const endMs = rs[rs.length - 1]!.tMs + 150;
  const firstNew = rs.find((row) => row.value === NEW)!;
  const events = [{ at: set.tMs, value: set.value as string | null }, ...fills(rs)];
  return {
    kind: "lanes",
    run,
    lanes: [
      { id: "R", role: "client" },
      { id: "W", role: "client" },
      { id: "redis", role: "cache" },
      { id: "pg", role: "store" },
    ],
    spans: [
      ...valueSpans("redis", events, endMs, change),
      ...valueSpans(
        "pg",
        [
          { at: 0, value: OLD },
          { at: update.tMs, value: NEW },
        ],
        endMs,
        change,
      ),
    ],
    marks: [
      { lane: "R", at: select.tMs, tone: "on", text: `SELECT ${select.value}` },
      { lane: "R", at: set.tMs, tone: "fail", text: `SET ${set.value}` },
      ...readMarks(rs, "R", change),
      // DEL follows UPDATE by about 1 ms, so one label covers both ticks.
      { lane: "W", at: update.tMs, tone: "on", text: `UPDATE, DEL ${del.value}` },
      { lane: "W", at: del.tMs, tone: "on" },
    ],
    endMs,
    staleFrom: update.tMs,
    staleTo: firstNew.tMs,
  };
}

function coldRun(): BurstRun {
  const run = RUN.cold;
  const loads = runRows(run)
    .filter((row) => row.metric === "load")
    .map((row) => ({ kind: "load" as const, from: row.tMs, to: Number(row.value) }))
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const done = runRows(run).filter((row) => row.metric === "done");
  return {
    kind: "burst",
    run,
    rows: loads,
    endMs: Math.max(...done.map((row) => Number(row.value))) + 1,
    dbCalls: Number(recorded(run, "db_calls").value),
  };
}

/** The lease run up to R3's reads that show the new value; later reads add nothing. */
export const LEASE_END_MS = 1250;

function leaseRun(): LanesRun {
  const run = RUN.lease;
  const r1Lease = recorded(run, "lease", "R1");
  const r1Select = recorded(run, "select", "R1");
  const r1Set = recorded(run, "set", "R1");
  const r2Start = recorded(run, "start", "R2");
  const r2Lease = recorded(run, "lease", "R2");
  const r2Result = recorded(run, "result", "R2");
  const update = recorded(run, "update", "W");
  const del = recorded(run, "del", "W");
  const change = { at: update.tMs, value: NEW };
  const r3 = reads(run, ["R3"]).filter((row) => row.tMs < LEASE_END_MS);
  const endMs = LEASE_END_MS;
  return {
    kind: "lanes",
    run,
    lanes: [
      { id: "R1", role: "client" },
      { id: "R2", role: "client" },
      { id: "R3", role: "client" },
      { id: "W", role: "client" },
      { id: "redis", role: "cache" },
    ],
    spans: [
      { lane: "redis", from: r1Lease.tMs, to: del.tMs, label: "lease R1", tone: "block" },
      { lane: "redis", from: r2Result.tMs, to: endMs, label: r2Result.value, tone: "probe" },
      { lane: "R2", from: r2Start.tMs, to: r2Lease.tMs, label: "wait", tone: "block" },
    ],
    marks: [
      { lane: "R1", at: r1Select.tMs, tone: "on", text: `SELECT ${r1Select.value}` },
      { lane: "R1", at: r1Set.tMs, tone: "block", text: `set ${r1Set.value}` },
      { lane: "R2", at: r2Result.tMs, tone: "probe", text: r2Result.value },
      ...readMarks(r3, "R3", change),
      { lane: "W", at: update.tMs, tone: "on", text: "UPDATE" },
      { lane: "W", at: del.tMs, tone: "on", text: "DEL" },
    ],
    endMs,
    staleFrom: update.tMs,
    staleTo: r2Result.tMs,
  };
}

export const CACHE_RUNS: Record<SceneId, CacheRun> = {
  fill: fillRun(),
  ttl: ttlRun(),
  deleteFirst: deleteFirstRun(),
  staleSet: staleSetRun(),
  cold: coldRun(),
  lease: leaseRun(),
};

/** The card loop: the fill run's bars. */
export const THUMBNAIL_SCENE: SceneId = "fill";
export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: every bar drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
