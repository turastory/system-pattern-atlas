/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two recorded runs side by side, top and bottom.
 * - Start: a user's profile bio is v0 on the PostgreSQL 17 primary and on replica r2, which
 *   replays each commit 1.5 s late (recovery_min_apply_delay).
 * - Event: the user writes v1 on the primary and reads it back on r2.
 * - Notice: on top the read right after the commit returns v0 (red) and later reads stay v0 until
 *   r2 applies v1; below the read first waits for r2 to replay the write's WAL position, then
 *   returns v1 (green).
 */

/**
 * The read-your-writes scenes replay recorded runs (research/verify/read-your-writes, copied to
 * evidence/verify/read-your-writes/results.tsv): nothing here is simulated. This module turns the
 * recorded rows of one case into what a scene needs at a given moment.
 *
 * - A case starts (0 ms) just before the user's write; times are ms from then, as recorded.
 * - r1 replays at once and r2 runs with recovery_min_apply_delay; a watcher polled both replicas
 *   every 20 ms, and `applyAt` is the poll that first saw v1.
 * - A read is fresh when it returned v1, the user's own write, and stale when it returned v0.
 */

export type NodeName = "primary" | "r1" | "r2";
export type SceneCase = "primary" | "replica" | "window" | "lsn-wait" | "lsn-fallback";
export const SCENE_CASES: readonly SceneCase[] = [
  "primary",
  "replica",
  "window",
  "lsn-wait",
  "lsn-fallback",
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

export interface Read {
  readonly step: string;
  readonly node: NodeName;
  readonly at: number;
  readonly doneAt: number;
  readonly value: string;
  readonly fresh: boolean;
}

/** The wait before a routed read: CAUGHT_UP_SQL checks on r2 until caught up or timed out. */
export interface Check {
  readonly from: number;
  readonly to: number;
  readonly caughtUp: boolean;
  readonly checks: number;
  readonly timeoutMs: number;
}

export interface Run {
  readonly case: SceneCase;
  readonly writeAt: number;
  /** When COMMIT returned to the user. */
  readonly ackAt: number;
  /** The primary's WAL position the user kept after the write, in the lsn cases. */
  readonly token: string | null;
  readonly applyAt: Readonly<Record<"r1" | "r2", number>>;
  readonly reads: readonly Read[];
  readonly check: Check | null;
  /** In the window case: reads go to the primary for this long after the write. */
  readonly windowMs: number | null;
  /** The recorded case keeps watching the replicas until here. */
  readonly endsAt: number;
}

/** Every case ran until this many ms after the write (TAIL_MS in run.mjs). */
export const CASE_LENGTH_MS = 2_200;

const num = (value: number | null, what: string): number => {
  if (value === null) throw new Error(`missing ${what}`);
  return value;
};

const noteNumber = (note: string, key: string): number | null => {
  const match = new RegExp(`${key}=([0-9.]+)`).exec(note);
  return match ? Number(match[1]) : null;
};

export function runOf(data: RecordedData, sceneCase: SceneCase): Run {
  const rows = data.rows.filter((row) => row.case === sceneCase);
  const find = (step: string) => {
    const row = rows.find((item) => item.step === step);
    if (!row) throw new Error(`${sceneCase} has no ${step}`);
    return row;
  };
  const write = find("write");
  const token = rows.find((row) => row.step === "token");
  const checkRow = rows.find((row) => row.step === "check");
  const reads = rows
    .filter((row) => row.session === "user" && row.step.startsWith("read."))
    .map((row) => ({
      step: row.step,
      node: row.node as NodeName,
      at: num(row.invokedMs, row.step),
      doneAt: num(row.respondedMs, row.step),
      value: row.value,
      fresh: row.result === "fresh",
    }));
  const windowRow = rows.find((row) => row.note.includes("window_ms="));
  return {
    case: sceneCase,
    writeAt: num(write.invokedMs, "write"),
    ackAt: num(write.respondedMs, "write"),
    token: token?.value ?? null,
    applyAt: {
      r1: num(find("apply.r1").respondedMs, "apply.r1"),
      r2: num(find("apply.r2").respondedMs, "apply.r2"),
    },
    reads,
    check: checkRow
      ? {
          from: num(checkRow.invokedMs, "check"),
          to: num(checkRow.respondedMs, "check"),
          caughtUp: checkRow.result === "caught-up",
          checks: Number(checkRow.value),
          timeoutMs: noteNumber(checkRow.note, "timeout_ms") ?? 0,
        }
      : null,
    windowMs: windowRow ? noteNumber(windowRow.note, "window_ms") : null,
    endsAt: CASE_LENGTH_MS,
  };
}

/** Whether the user saw their own write: every read after the commit returned v1. */
export type Outcome = "saw-own-write" | "missed-own-write";

export const outcomeOf = (run: Run): Outcome =>
  run.reads.every((read) => read.fresh) ? "saw-own-write" : "missed-own-write";

/** What the scene shows at `ms`. */
export type Step = "idle" | "write" | "check" | "read" | "after";

export interface SceneState {
  readonly values: Readonly<Record<NodeName, "v0" | "v1">>;
  /** The user's latest finished read. */
  readonly lastRead: Read | null;
  /** A read in flight (shown for at least READ_SHOW_MS so a 1 ms read is visible). */
  readonly reading: Read | null;
  readonly checking: boolean;
  readonly step: Step;
  readonly staleReads: number;
  readonly reads: number;
}

/** A read stays lit this long in scene time even when the query took 1 ms. */
export const READ_SHOW_MS = 140;

export function stateAt(run: Run, ms: number): SceneState {
  const done = run.reads.filter((read) => read.doneAt <= ms);
  const reading =
    run.reads.find((read) => read.at <= ms && ms < Math.max(read.doneAt, read.at + READ_SHOW_MS)) ??
    null;
  const checking = run.check !== null && run.check.from <= ms && ms < run.check.to;
  const written = ms >= run.ackAt;
  const step: Step =
    ms < run.writeAt
      ? "idle"
      : checking
        ? "check"
        : reading
          ? "read"
          : ms < run.ackAt + READ_SHOW_MS
            ? "write"
            : "after";
  return {
    values: {
      primary: written ? "v1" : "v0",
      r1: ms >= run.applyAt.r1 ? "v1" : "v0",
      r2: ms >= run.applyAt.r2 ? "v1" : "v0",
    },
    lastRead: done.at(-1) ?? null,
    reading,
    checking,
    step,
    staleReads: done.filter((read) => !read.fresh).length,
    reads: done.length,
  };
}

/** The no-delay summary: big transactions read on r1 right after COMMIT. */
export interface NaturalLag {
  readonly stale: number;
  readonly iterations: number;
  readonly medianMs: number;
  readonly maxMs: number;
}

export function naturalLagOf(data: RecordedData): NaturalLag {
  const row = data.rows.find((item) => item.case === "natural-lag");
  if (!row) throw new Error("no natural-lag summary");
  const [stale = 0, iterations = 0] = row.value.split("/").map(Number);
  return {
    stale,
    iterations,
    medianMs: noteNumber(row.note, "until_visible_median_ms") ?? 0,
    maxMs: noteNumber(row.note, "until_visible_max_ms") ?? 0,
  };
}

/** The scene plays recorded time this many times slower. */
export const SLOW = 2;

/** The card replays these two cases, one above the other. */
export const THUMBNAIL_SCENARIO = {
  lanes: ["replica", "lsn-wait"],
  periodMs: CASE_LENGTH_MS * SLOW + 1_400,
  /** Shown when motion is reduced: both lanes have finished. */
  stillAtMs: CASE_LENGTH_MS * SLOW,
} as const satisfies {
  lanes: readonly [SceneCase, SceneCase];
  periodMs: number;
  stillAtMs: number;
};
