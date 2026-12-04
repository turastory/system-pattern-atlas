/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two recorded runs, top and bottom.
 * - Start: a counter is 0 on a PostgreSQL 17 primary and two replicas; r1 replays at once, r2
 *   replays each commit 1.5 s late (recovery_min_apply_delay).
 * - Event: a writer bumps the counter every 0.4 s; one reader reads it every 0.4 s (a read that
 *   waits pushes the reads whose slot has passed right after it).
 * - Notice: on top the reader alternates r1 and r2 and its line drops back down (red dots); below
 *   it sticks to r1, r1 dies, and on r2 it waits until r2 has replayed as far as it already read,
 *   so its line never drops.
 */

/**
 * The monotonic-reads scenes replay recorded runs (research/verify/monotonic-reads, copied to
 * evidence/verify/monotonic-reads/results.tsv): nothing here is simulated. This module turns the
 * recorded rows of one case into what a scene needs at a given moment.
 *
 * - A case starts (0 ms) with the writer's first write; times are ms from then, as recorded.
 * - A watcher polled both replicas every 20 ms; `applies` holds each value change it saw.
 * - A read went back when it returned less than the reader had already seen.
 */

export type ReplicaName = "r1" | "r2";
export type SceneCase = "one-replica" | "round-robin" | "sticky-failover" | "lsn-floor-failover";
export const SCENE_CASES: readonly SceneCase[] = [
  "one-replica",
  "round-robin",
  "sticky-failover",
  "lsn-floor-failover",
];

export interface RecordedRow {
  readonly case: string;
  readonly step: string;
  readonly session: string;
  readonly node: string;
  readonly statement: string;
  readonly invokedMs: number | null;
  readonly respondedMs: number | null;
  readonly result: string;
  readonly value: string;
  readonly note: string;
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly version: string;
  readonly rows: readonly RecordedRow[];
}

export interface Write {
  readonly value: number;
  /** When the commit returned to the writer. */
  readonly at: number;
}

export interface Apply {
  readonly replica: ReplicaName;
  readonly value: number;
  readonly at: number;
}

export interface Read {
  readonly n: number;
  readonly replica: ReplicaName;
  readonly at: number;
  readonly doneAt: number;
  readonly value: number;
  /** Less than a value the reader already saw. */
  readonly back: boolean;
  /** REPLAY_SQL checks that found the replica behind the reader's floor (lsn case). */
  readonly behindChecks: number;
  /** The reader's floor after this read (lsn case). */
  readonly floor: string | null;
}

export interface Run {
  readonly case: SceneCase;
  readonly writes: readonly Write[];
  readonly applies: readonly Apply[];
  readonly reads: readonly Read[];
  /** When `docker kill` on r1 returned, in the failover cases. */
  readonly killAt: number | null;
  readonly endsAt: number;
}

/** Every case ran until this many ms after the first write (TAIL_MS in run.mjs). */
export const CASE_LENGTH_MS = 3_500;
/** The writer wrote 1 to 8. */
export const TOP_VALUE = 8;

const num = (value: number | null, what: string): number => {
  if (value === null) throw new Error(`missing ${what}`);
  return value;
};

export function runOf(data: RecordedData, sceneCase: SceneCase): Run {
  const rows = data.rows.filter((row) => row.case === sceneCase);
  const kill = rows.find((row) => row.step === "kill");
  return {
    case: sceneCase,
    writes: rows
      .filter((row) => row.session === "writer")
      .map((row) => ({ value: Number(row.value), at: num(row.respondedMs, row.step) })),
    applies: rows
      .filter((row) => row.session === "watch")
      .map((row) => ({
        replica: row.node as ReplicaName,
        value: Number(row.value),
        at: num(row.respondedMs, row.step),
      }))
      .sort((left, right) => left.at - right.at),
    reads: rows
      .filter((row) => row.session === "reader")
      .map((row) => ({
        n: Number(row.step.split(".")[1]),
        replica: row.node as ReplicaName,
        at: num(row.invokedMs, row.step),
        doneAt: num(row.respondedMs, row.step),
        value: Number(row.value),
        back: row.result === "back",
        behindChecks: Number(/behind_checks=(\d+)/.exec(row.note)?.[1] ?? 0),
        floor: /floor=([0-9A-F]+\/[0-9A-F]+)/.exec(row.note)?.[1] ?? null,
      }))
      .sort((left, right) => left.n - right.n),
    killAt: kill ? num(kill.respondedMs, "kill") : null,
    endsAt: CASE_LENGTH_MS,
  };
}

/** Whether the reader ever went back. */
export type Outcome = "went-back" | "monotonic";

export const outcomeOf = (run: Run): Outcome =>
  run.reads.some((read) => read.back) ? "went-back" : "monotonic";

/** A read stays lit this long, in recorded ms, even when the query took 1 ms. */
export const READ_SHOW_MS = 160;

export interface SceneState {
  readonly primary: number;
  readonly replicas: Readonly<Record<ReplicaName, number>>;
  readonly r1Down: boolean;
  readonly lastRead: Read | null;
  /** A read in flight, or just finished and still lit. */
  readonly reading: Read | null;
  /** The reader is waiting for a replica to reach its floor. */
  readonly waiting: boolean;
  readonly reads: number;
  readonly back: number;
}

export function stateAt(run: Run, ms: number): SceneState {
  const latest = (replica: ReplicaName) =>
    run.applies.filter((apply) => apply.replica === replica && apply.at <= ms).at(-1)?.value ?? 0;
  const done = run.reads.filter((read) => read.doneAt <= ms);
  const reading =
    run.reads.find((read) => read.at <= ms && ms < Math.max(read.doneAt, read.at + READ_SHOW_MS)) ??
    null;
  return {
    primary: run.writes.filter((write) => write.at <= ms).at(-1)?.value ?? 0,
    replicas: { r1: latest("r1"), r2: latest("r2") },
    r1Down: run.killAt !== null && ms >= run.killAt,
    lastRead: done.at(-1) ?? null,
    reading,
    waiting: reading !== null && reading.behindChecks > 0 && ms < reading.doneAt,
    reads: done.length,
    back: done.filter((read) => read.back).length,
  };
}

/** The scene plays recorded time this many times slower. */
export const SLOW = 1.6;

/** The card replays these two cases, one above the other. */
export const THUMBNAIL_SCENARIO = {
  lanes: ["round-robin", "lsn-floor-failover"],
  periodMs: CASE_LENGTH_MS * SLOW + 1_200,
  /** Shown when motion is reduced: both lanes have finished. */
  stillAtMs: CASE_LENGTH_MS * SLOW,
} as const satisfies {
  lanes: readonly [SceneCase, SceneCase];
  periodMs: number;
  stillAtMs: number;
};
