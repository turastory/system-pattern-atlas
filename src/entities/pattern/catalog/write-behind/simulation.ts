/**
 * Write-behind as recorded runs (research/verify/write-behind, copied to recordedRuns.ts).
 * Local runs on one machine with postgres:17.12 and redis:7.4 (7.4.12, appendonly yes,
 * appendfsync everysec) in Docker. The app writes 200 times over keys k0..k9, 10 ms apart,
 * version i for write i:
 * - through: each write waits for PostgreSQL (one row), then SET.
 * - buffer: WriteBehindBuffer in the app's memory, one batch upsert every 500 ms.
 * - kill: the same, and the app is killed 1250 ms after its first acknowledged write.
 * - stream: the cache write and a stream entry in one Redis transaction, a consumer group
 *   flusher; killed the same way and restarted 500 ms later.
 *
 * Thumbnail scenario (the "buffer" run up to its third flush, lanes app, queue, PostgreSQL):
 * - Writes are acknowledged at once; the queue of writes the database lacks grows.
 * - Every 500 ms a flush writes about 10 rows and the queue drops to zero.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/write-behind/recordedRuns";

export type SceneId = "through" | "buffer" | "kill" | "stream";
export type LaneId = "app" | "queue" | "pg";

export const RUN: Record<SceneId, string> = {
  through: "wb/through",
  buffer: "wb/buffer",
  kill: "wb/kill",
  stream: "wb/stream",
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

/** An acknowledged write: run time, write number (its version) and key. */
export interface Ack {
  readonly at: number;
  readonly version: number;
  readonly key: string;
}

/** A committed batch: run time, rows written, the highest version PostgreSQL then held. */
export interface Flush {
  readonly at: number;
  readonly rows: number;
  readonly upto: number;
  /** Stream entries the batch consumed (stream run only). */
  readonly entries?: number;
}

/** One point of the queue line: writes acknowledged but not yet in PostgreSQL. */
export interface QueuePoint {
  readonly at: number;
  readonly pending: number;
}

export interface BehindRun {
  readonly id: SceneId;
  readonly run: string;
  readonly acks: readonly Ack[];
  readonly flushes: readonly Flush[];
  readonly queue: readonly QueuePoint[];
  readonly killedAt?: number;
  readonly restartedAt?: number;
  readonly endMs: number;
  /** Acknowledged writes PostgreSQL never got (the recorded "lost" row). */
  readonly lost: number;
  /** Rows PostgreSQL wrote, as pg_stat_user_tables counted them. */
  readonly rowsWritten: number;
  /** Statements that wrote them: one per write (through) or one per flush. */
  readonly statements: number;
}

/** The scene starts this long before the first write. */
const LEAD_MS = 80;

/** "upto v63, entries 29" gives 63 and 29. */
export function parseFlushNote(note: string): { upto: number; entries?: number } {
  const upto = Number(/upto v(\d+)/.exec(note)?.[1] ?? 0);
  const entries = /entries (\d+)/.exec(note)?.[1];
  return entries === undefined ? { upto } : { upto, entries: Number(entries) };
}

/** Writes acknowledged by `now` that PostgreSQL does not hold yet. */
export function pendingAt(acks: readonly Ack[], flushes: readonly Flush[], now: number): number {
  let upto = 0;
  for (const flush of flushes) if (flush.at <= now) upto = Math.max(upto, flush.upto);
  return acks.filter((ack) => ack.at <= now && ack.version > upto).length;
}

function behindRun(id: SceneId): BehindRun {
  const run = RUN[id];
  const rows = runRows(run);
  const writeRows = rows.filter((row) => row.metric === "write");
  const t0 = (writeRows[0]?.tMs ?? 0) - LEAD_MS;
  const at = (row: RecordedRow) => row.tMs - t0;
  const acks = writeRows.map((row) => {
    const [key = "", value = ""] = row.note.split("=");
    return { at: at(row), version: Number(value.slice(1)), key };
  });
  const flushes: Flush[] =
    id === "through"
      ? acks.map((ack) => ({ at: ack.at, rows: 1, upto: ack.version }))
      : rows
          .filter((row) => row.metric === "flush")
          .map((row) => ({ at: at(row), rows: Number(row.value), ...parseFlushNote(row.note) }));
  const killed = rows.find((row) => row.metric === "event" && row.value === "killed");
  const restarted = rows.find((row) => row.metric === "event" && row.value === "restarted");
  const killedAt = killed ? at(killed) : undefined;
  const lastFlush = flushes[flushes.length - 1]?.at ?? 0;
  const lastAck = acks[acks.length - 1]?.at ?? 0;
  const endMs = id === "kill" ? (killedAt ?? lastAck) + 600 : Math.max(lastFlush, lastAck) + 200;
  const times = [...new Set([0, ...acks.map((ack) => ack.at), ...flushes.map((f) => f.at)])]
    .filter((time) => time <= endMs)
    .sort((a, b) => a - b);
  const queue = times.map((time) => ({ at: time, pending: pendingAt(acks, flushes, time) }));
  const statementsNote = recorded(run, "rows_written").note;
  return {
    id,
    run,
    acks,
    flushes,
    queue,
    killedAt,
    restartedAt: restarted ? at(restarted) : undefined,
    endMs,
    lost: Number(recorded(run, "lost").value),
    rowsWritten: Number(recorded(run, "rows_written").value),
    statements: Number(/(\d+) statements/.exec(statementsNote)?.[1] ?? 0),
  };
}

export const BEHIND_RUNS: Record<SceneId, BehindRun> = {
  through: behindRun("through"),
  buffer: behindRun("buffer"),
  kill: behindRun("kill"),
  stream: behindRun("stream"),
};

/** The recorded p50 write latency of a run, e.g. "1.86". */
export function p50(run: string): string {
  return recorded(run, "summary", "app").value.replace(/^p50 | ms$/g, "");
}

/** The recorded lag summary, e.g. { p50: 266, max: 507 }. */
export function lag(run: string): { p50: number; max: number } {
  const value = recorded(run, "lag").value;
  const [, p, max] = /p50 (\d+) ms, max (\d+) ms/.exec(value) ?? [];
  return { p50: Number(p), max: Number(max) };
}

/** Flushes closer than `gapMs` drawn as one mark: their rows add up. */
export function flushMarks(
  flushes: readonly Flush[],
  gapMs = 60,
): readonly { at: number; rows: number }[] {
  const marks: { at: number; rows: number }[] = [];
  for (const flush of flushes) {
    const last = marks[marks.length - 1];
    if (last && flush.at - last.at < gapMs) last.rows += flush.rows;
    else marks.push({ at: flush.at, rows: flush.rows });
  }
  return marks;
}

/** How many of `times` are at or before `now`. */
export function countUntil(times: readonly number[], now: number): number {
  let count = 0;
  for (const time of times) if (time <= now) count++;
  return count;
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 6_000, holdMs: 2_600 } as const;

export function runTimeAt(
  scene: BehindRun,
  elapsed: number,
  playMs: number = SCENE_TIMING.playMs,
): number {
  return Math.min(1, elapsed / playMs) * scene.endMs;
}

export const THUMBNAIL_SCENE: SceneId = "buffer";
/** The thumbnail ends just after the buffer run's third flush. */
export const THUMBNAIL_END_MS = (BEHIND_RUNS.buffer.flushes[2]?.at ?? 0) + 60;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, right after the third flush. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
