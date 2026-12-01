import { Replica, type ChangeEvent, type ProductRow } from "@/snippets/change-data-capture/cdc";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: the connector snapshots the three rows of products, then streams the binlog. Five
 *   commits follow (two updates, an insert, a delete, another update).
 * - Event: the connector crashes at 3.5 s, after the delete was sent but before Kafka Connect
 *   recorded its offset. It restarts 0.8 s later from the last recorded binlog position.
 * - Notice: the delete is sent again (a duplicate in the topic), the replica skips it by binlog
 *   position, and the replica still ends equal to the table.
 */

/**
 * Change data capture simulation: a MySQL table, its binlog, a Debezium-style connector, a Kafka
 * topic and a consumer that keeps a replica with Replica from the TypeScript example.
 *
 * Model rules (one tick is TICK_MS; times are model values, not product defaults):
 * - Commits happen on a fixed schedule; each one appends a row event to the binlog with the next
 *   position.
 * - snapshot.mode "initial": with no recorded offset, the connector reads the current binlog
 *   position, then emits one read event (op "r") per row, all carrying that position, then marks
 *   the snapshot complete and streams from that position. "no_data" skips the rows and streams
 *   from the current position.
 * - Streaming: the connector reads each binlog event READ_MS after it is written and produces one
 *   record (plus a tombstone after a delete when tombstones.on.delete is true).
 * - Kafka Connect records the connector's offset (snapshot state and last binlog position) every
 *   offset.flush.interval.ms while the connector runs.
 * - A crash drops everything after the last recorded offset. After RESTART_MS the connector starts
 *   again from that offset: an unfinished snapshot starts over, streaming re-reads every event
 *   after the recorded position, so those records reach the topic twice.
 * - The consumer reads the topic in order, one record per CONSUME_MS, and applies it to its replica.
 */

export const TICK_MS = 50;
export const READ_MS = 200;
export const SNAPSHOT_STEP_MS = 200;
export const CATCH_UP_MS = 100;
export const RESTART_MS = 800;
export const CONSUME_MS = 150;
export const DURATION_MS = 6_000;

export const BINLOG_FILE = "mysql-bin.000003";
export const TOPIC = "shop.inventory.products";

export type SnapshotMode = "initial" | "no_data";
export const SNAPSHOT_MODES: readonly SnapshotMode[] = ["initial", "no_data"];

export interface SimulationParams {
  readonly snapshotMode: SnapshotMode;
  readonly offsetFlushIntervalMs: number;
  readonly tombstonesOnDelete: boolean;
  /** When the connector process crashes, or null for no crash. */
  readonly crashAtMs: number | null;
}

/** The config name each parameter stands for (connector config, or the Connect worker's). */
export const CONFIG_NAMES = {
  snapshotMode: "snapshot.mode",
  offsetFlushIntervalMs: "offset.flush.interval.ms",
  tombstonesOnDelete: "tombstones.on.delete",
} as const;

export const INITIAL_ROWS: readonly ProductRow[] = [
  { id: 1, name: "pen", price: 10 },
  { id: 2, name: "cup", price: 20 },
  { id: 3, name: "lamp", price: 30 },
];

type Commit =
  | { readonly at: number; readonly op: "c" | "u"; readonly row: ProductRow }
  | { readonly at: number; readonly op: "d"; readonly id: number };

export const COMMITS: readonly Commit[] = [
  { at: 2_000, op: "u", row: { id: 1, name: "pen", price: 12 } },
  { at: 2_600, op: "c", row: { id: 4, name: "desk", price: 40 } },
  { at: 3_200, op: "d", id: 3 },
  { at: 3_800, op: "u", row: { id: 4, name: "desk", price: 45 } },
  { at: 4_400, op: "u", row: { id: 1, name: "pen", price: 15 } },
];

/** Position of the first binlog event; each commit adds POSITION_STEP. */
export const FIRST_POSITION = 1_000;
export const POSITION_STEP = 100;

export interface BinlogEntry {
  readonly pos: number;
  readonly at: number;
  readonly event: Omit<ChangeEvent, "source" | "ts_ms">;
}

export interface TopicRecord {
  /** Kafka offset in the topic. */
  readonly offset: number;
  readonly key: number;
  /** "tombstone" for the null-valued record after a delete. */
  readonly op: ChangeEvent["op"] | "tombstone";
  /** Binlog position the record carries. */
  readonly pos: number;
  readonly producedAt: number;
  /** The same binlog event (or snapshot read) was already in the topic. */
  readonly replayed: boolean;
}

export type ConnectorPhase = "starting" | "snapshot" | "streaming" | "down";

export interface RecordedOffset {
  readonly snapshotDone: boolean;
  /** Last binlog position the connector has emitted. */
  readonly pos: number;
}

export interface Frame {
  readonly at: number;
  readonly table: readonly ProductRow[];
  readonly binlog: readonly BinlogEntry[];
  readonly connector: {
    readonly phase: ConnectorPhase;
    /** In memory: what it has emitted so far. */
    readonly position: RecordedOffset | null;
    /** What Kafka Connect last recorded. */
    readonly recorded: RecordedOffset | null;
  };
  readonly topic: readonly TopicRecord[];
  readonly consumer: {
    /** Next topic offset to read. */
    readonly offset: number;
    readonly replica: readonly ProductRow[];
    readonly skipped: number;
  };
  readonly counters: {
    readonly produced: number;
    readonly replayed: number;
    readonly tombstones: number;
    readonly crashes: number;
    readonly flushes: number;
  };
}

export interface Trace {
  readonly frames: readonly Frame[];
  readonly final: Frame;
  /** Rows the table has and the replica lacks, or holds with another value. */
  readonly mismatched: readonly number[];
}

/** Runs the model from 0 to DURATION_MS. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  if (params.offsetFlushIntervalMs <= 0 || params.offsetFlushIntervalMs % TICK_MS !== 0)
    throw new Error(`offset.flush.interval.ms must be a positive multiple of ${TICK_MS}`);
  let table: ProductRow[] = [...INITIAL_ROWS];
  const binlog: BinlogEntry[] = [];
  const topic: TopicRecord[] = [];
  const pending = [...COMMITS];
  const replica = new Replica();
  /** Binlog positions (and the snapshot position) already sent, to mark replays. */
  const sent = new Set<string>();

  /** The connector process: phase, what it has emitted, and snapshot work in progress. */
  const conn: {
    phase: ConnectorPhase;
    position: RecordedOffset | null;
    /** The rows and position captured when the snapshot began, and the next row to read. */
    snapshot: { pos: number; rows: readonly ProductRow[]; next: number } | null;
  } = { phase: "starting", position: null, snapshot: null };
  let recorded: RecordedOffset | null = null;
  let busyUntil = 0;
  let restartAt = 0;
  let crashed = false;
  let consumerOffset = 0;
  let consumerFree = 0;
  let skipped = 0;
  const counters = { produced: 0, replayed: 0, tombstones: 0, crashes: 0, flushes: 0 };
  const frames: Frame[] = [];

  const binlogEnd = () => binlog.at(-1)?.pos ?? FIRST_POSITION - POSITION_STEP;

  const produce = (at: number, key: number, op: TopicRecord["op"], pos: number) => {
    const id = `${op === "tombstone" ? "t" : op}:${key}:${pos}`;
    const replayed = sent.has(id);
    sent.add(id);
    topic.push({ offset: topic.length, key, op, pos, producedAt: at, replayed });
    counters.produced += 1;
    if (replayed) counters.replayed += 1;
    if (op === "tombstone") counters.tombstones += 1;
  };

  /** Starts (or restarts) from the recorded offset. */
  const start = (at: number) => {
    conn.position = recorded;
    busyUntil = at + SNAPSHOT_STEP_MS;
    if (recorded?.snapshotDone || params.snapshotMode === "no_data") {
      conn.phase = "streaming";
      conn.position = recorded ?? { snapshotDone: true, pos: binlogEnd() };
      conn.snapshot = null;
    } else {
      conn.phase = "snapshot";
      // Read the current binlog position, then read the rows as of that position.
      conn.snapshot = { pos: binlogEnd(), rows: table, next: 0 };
    }
  };

  for (let at = 0; at <= DURATION_MS; at += TICK_MS) {
    // 1. Commits.
    while (pending[0] && pending[0].at <= at) {
      const commit = pending.shift()!;
      const pos = binlogEnd() + POSITION_STEP;
      if (commit.op === "d") {
        const before = table.find((row) => row.id === commit.id) ?? null;
        table = table.filter((row) => row.id !== commit.id);
        binlog.push({ pos, at, event: { op: "d", before, after: null } });
      } else {
        const before = table.find((row) => row.id === commit.row.id) ?? null;
        table = [...table.filter((row) => row.id !== commit.row.id), commit.row].toSorted(
          (left, right) => left.id - right.id,
        );
        binlog.push({ pos, at, event: { op: commit.op, before, after: commit.row } });
      }
    }

    // 2. Crash and restart.
    if (!crashed && params.crashAtMs !== null && at >= params.crashAtMs) {
      crashed = true;
      conn.phase = "down";
      conn.position = null;
      conn.snapshot = null;
      restartAt = at + RESTART_MS;
      counters.crashes += 1;
    }
    if (conn.phase === "starting" && at === 0) start(at);
    if (conn.phase === "down" && at >= restartAt) start(at);

    // 3. Connector work.
    if (conn.phase === "snapshot" && conn.snapshot && at >= busyUntil) {
      const row = conn.snapshot.rows[conn.snapshot.next];
      if (row) {
        produce(at, row.id, "r", conn.snapshot.pos);
        conn.snapshot.next += 1;
        busyUntil = at + SNAPSHOT_STEP_MS;
      } else {
        conn.position = { snapshotDone: true, pos: conn.snapshot.pos };
        conn.phase = "streaming";
        conn.snapshot = null;
      }
    } else if (conn.phase === "streaming" && conn.position && at >= busyUntil) {
      const from = conn.position.pos;
      const next = binlog.find((entry) => entry.pos > from);
      if (next && at >= next.at + READ_MS) {
        const key = (next.event.after ?? next.event.before)?.id ?? 0;
        produce(at, key, next.event.op, next.pos);
        if (next.event.op === "d" && params.tombstonesOnDelete)
          produce(at, key, "tombstone", next.pos);
        conn.position = { snapshotDone: true, pos: next.pos };
        busyUntil = at + CATCH_UP_MS;
      }
    }

    // 4. Kafka Connect records the offset on its interval.
    if (
      conn.phase !== "down" &&
      at > 0 &&
      at % params.offsetFlushIntervalMs === 0 &&
      conn.position
    ) {
      recorded = conn.position;
      counters.flushes += 1;
    }

    // 5. Consumer.
    const record = topic[consumerOffset];
    if (record && at >= Math.max(record.producedAt + CONSUME_MS, consumerFree)) {
      const result = replica.apply(toChangeRecord(record, binlog, INITIAL_ROWS));
      if (result === "duplicate") skipped += 1;
      consumerOffset += 1;
      consumerFree = at + CONSUME_MS;
    }

    frames.push({
      at,
      table,
      binlog: [...binlog],
      connector: { phase: conn.phase, position: conn.position, recorded },
      topic: [...topic],
      consumer: { offset: consumerOffset, replica: replica.all(), skipped },
      counters: { ...counters },
    });
  }

  const final = frames.at(-1)!;
  return { frames, final, mismatched: mismatchedIds(final.table, final.consumer.replica) };
}

/** The change record the consumer receives for a topic record. */
function toChangeRecord(
  record: TopicRecord,
  binlog: readonly BinlogEntry[],
  initialRows: readonly ProductRow[],
) {
  const key = { id: record.key };
  if (record.op === "tombstone") return { key, value: null };
  const source = { file: BINLOG_FILE, pos: record.pos, row: 0 };
  if (record.op === "r") {
    // A snapshot read carries the row as it was at the snapshot position.
    const after = rowAt(record.key, record.pos, binlog, initialRows);
    return {
      key,
      value: { op: "r" as const, before: null, after, source, ts_ms: record.producedAt },
    };
  }
  const entry = binlog.find((candidate) => candidate.pos === record.pos);
  if (!entry) throw new Error(`no binlog entry at ${record.pos}`);
  return { key, value: { ...entry.event, source, ts_ms: record.producedAt } };
}

/** The row with `id` after every binlog event up to and including `pos`. */
function rowAt(
  id: number,
  pos: number,
  binlog: readonly BinlogEntry[],
  initialRows: readonly ProductRow[],
): ProductRow | null {
  let row = initialRows.find((candidate) => candidate.id === id) ?? null;
  for (const entry of binlog) {
    if (entry.pos > pos) break;
    if ((entry.event.after ?? entry.event.before)?.id === id) row = entry.event.after;
  }
  return row;
}

function mismatchedIds(table: readonly ProductRow[], replica: readonly ProductRow[]): number[] {
  const ids = new Set([...table, ...replica].map((row) => row.id));
  return [...ids]
    .filter((id) => {
      const left = table.find((row) => row.id === id);
      const right = replica.find((row) => row.id === id);
      return JSON.stringify(left) !== JSON.stringify(right);
    })
    .toSorted((left, right) => left - right);
}

/** The frame at time `ms` (the last tick at or before it). */
export function frameAt(trace: Trace, ms: number): Frame {
  const index = Math.min(Math.max(Math.floor(ms / TICK_MS), 0), trace.frames.length - 1);
  return trace.frames[index]!;
}

/** The scenario the catalog thumbnail replays: a crash between the delete and the offset flush. */
export const THUMBNAIL_SCENARIO = {
  params: {
    snapshotMode: "initial",
    offsetFlushIntervalMs: 1_500,
    tombstonesOnDelete: true,
    crashAtMs: 3_500,
  },
  periodMs: 6_500,
  /** Shown when motion is reduced: the replayed records are in the topic and skipped. */
  stillAtMs: 5_500,
} as const satisfies { params: SimulationParams; periodMs: number; stillAtMs: number };
