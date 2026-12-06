/**
 * Eviction policies as recorded runs (research/verify/cache-eviction, copied to recordedRuns.ts).
 * Local runs on one machine with redis:7.4 (7.4.12) in Docker, maxmemory 5mb. Every run reads
 * keys item:0..item:19999 (1000-byte values) in a Zipf order (s = 1, seed 7), each read a
 * cache-aside read (GET, on a miss SET), and records the hit ratio of every 5000 reads:
 * - noeviction: SETs past the limit are refused with OOM; nothing is evicted.
 * - lru: allkeys-lru. lfu (text only): allkeys-lfu. random (text only): allkeys-random.
 * - scanLru / scanLfu: 60000 reads, a scan of 20000 other keys read once each, 40000 reads.
 * - volatileTtl: volatile-ttl with every SET carrying a random TTL of 600 to 3599 s.
 * - volatile-lru with no TTL on any key (text only) refuses SETs like noeviction.
 *
 * Thumbnail scenario (scanLru above scanLfu, one bar per 5000 reads):
 * - Both rows fill to a steady hit ratio.
 * - A scan of 20000 one-time keys passes between bar 12 and 13.
 * - The LRU row drops right after the scan; the LFU row stays level.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/cache-eviction/recordedRuns";

export type SceneId = "noeviction" | "lru" | "scanLru" | "scanLfu" | "volatileTtl";

export const RUN = {
  noeviction: "ce/noeviction",
  lru: "ce/allkeys-lru",
  lfu: "ce/allkeys-lfu",
  random: "ce/allkeys-random",
  volatileTtl: "ce/volatile-ttl",
  volatileNoTtl: "ce/volatile-lru-nottl",
  scanLru: "ce/scan-lru",
  scanLfu: "ce/scan-lfu",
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

/** A number from a note like "reads=5000 hits=3058 evicted=0". */
export function noteNumber(note: string, name: string): number {
  return Number(new RegExp(`${name}=(\\d+)`).exec(note)?.[1] ?? Number.NaN);
}

/** One window of 5000 reads. */
export interface Window {
  /** Reads done when the window closed. */
  readonly reads: number;
  readonly ratio: number;
  /** INFO evicted_keys so far. */
  readonly evicted: number;
  /** SETs refused with OOM so far. */
  readonly refused: number;
}

export interface EvictionRun {
  readonly id: SceneId;
  readonly run: string;
  readonly policy: string;
  readonly windows: readonly Window[];
  /** Index of the first window after the scan, for scan runs. */
  readonly scanBefore?: number;
  /** How many of item:0..item:99 were cached right before and right after the scan. */
  readonly hot?: { readonly before: number; readonly after: number };
  /** Hit ratio of all Zipf reads. */
  readonly ratio: number;
  readonly evicted: number;
  readonly refused: number;
}

/** Hit ratio of all Zipf reads of a run, e.g. 0.7447. */
export function summaryRatio(run: string): number {
  return Number(recorded(run, "summary", "app").value);
}

/** INFO stats of a run at its end: evicted keys and refused SETs. */
export function endStats(run: string): { readonly evicted: number; readonly refused: number } {
  const row = recorded(run, "stats", "redis");
  return {
    evicted: Number(row.value.replace("evicted_keys ", "")),
    refused: noteNumber(row.note, "refused_sets"),
  };
}

function evictionRun(id: SceneId): EvictionRun {
  const run = RUN[id];
  const rows = runRows(run);
  const windows = rows
    .filter((row) => row.metric === "window")
    .map((row) => ({
      reads: noteNumber(row.note, "reads"),
      ratio: Number(row.value),
      evicted: noteNumber(row.note, "evicted"),
      refused: noteNumber(row.note, "refused"),
    }));
  const hot = rows.filter((row) => row.metric === "hot_cached").map((row) => Number(row.value));
  const scan = rows.find((row) => row.metric === "scan");
  const scanBefore = scan ? windows.findIndex((w) => w.reads > 60000) : undefined;
  return {
    id,
    run,
    policy: recorded(run, "workload").note,
    windows,
    ...(scanBefore === undefined ? {} : { scanBefore }),
    ...(hot.length === 2 ? { hot: { before: hot[0]!, after: hot[1]! } } : {}),
    ratio: summaryRatio(run),
    ...endStats(run),
  };
}

export const EVICTION_RUNS: Record<SceneId, EvictionRun> = {
  noeviction: evictionRun("noeviction"),
  lru: evictionRun("lru"),
  scanLru: evictionRun("scanLru"),
  scanLfu: evictionRun("scanLfu"),
  volatileTtl: evictionRun("volatileTtl"),
};

/** Percent with one decimal, e.g. 0.7447 gives "74.5". */
export function percent(ratio: number): string {
  return (ratio * 100).toFixed(1);
}

/** Bars drawn by `elapsed` of a `playMs` loop: all of them once the play time is over. */
export function barsShown(count: number, elapsed: number, playMs: number): number {
  return Math.min(count, Math.floor((elapsed / playMs) * count) + 1);
}

/** Scene loop: the windows appear over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_800 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both rows after the scan. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
