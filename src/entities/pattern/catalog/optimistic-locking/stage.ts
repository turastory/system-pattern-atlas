import {
  committedVersion,
  conflictOf,
  DEFAULT_ISOLATION,
  findRun,
  losingWrite,
  simulate,
  stepView,
  THUMBNAIL_PARAMS,
  type Database,
  type RecordedRun,
  type RecordedStep,
  type StepView,
  type StrategyRun,
  type VerifiedData,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Time ---------- */

/** Model milliseconds per stage-clock millisecond: the model runs at a quarter of the clock. */
export const SLOWDOWN = 4;

/** Where a writer's last attempt ended, or 0 before anything ended. */
function finishedAt(run: StrategyRun): number {
  return Math.max(
    0,
    ...run.events
      .filter((event) => event.kind === "commit" || event.kind === "give-up")
      .map((event) => event.t),
  );
}

/** The axis end for a run: its last commit or give-up, rounded up to 250 ms. */
export function axisEndMs(run: StrategyRun): number {
  return Math.max(250, Math.ceil((finishedAt(run) + 1) / 250) * 250);
}

/** Axis ticks: at most six, on a round step. */
export function axisTicks(endMs: number): number[] {
  const step = [50, 100, 200, 250, 500, 1000].find((ms) => endMs / ms <= 5) ?? 1000;
  return Array.from({ length: Math.floor(endMs / step) + 1 }, (_, index) => index * step);
}

/** The model time when every writer has finished. */
export function runEndMs(run: StrategyRun): number {
  return finishedAt(run);
}

/* ---------- One writer's row ---------- */

export interface RowView {
  readonly spans: readonly TimeSpan[];
  readonly marks: readonly TimeMark[];
  /** How the writer ended, once it has: the version it wrote, or a give-up. */
  readonly end:
    { readonly kind: "commit"; readonly version: number } | { readonly kind: "gave-up" } | null;
  /** The writer's chip: amber while backing off, red once it gave up. */
  readonly tone: Tone | undefined;
}

/**
 * One writer up to `now`: work between read and write is a bar (grey, amber once that attempt
 * lost the version check, red for the attempt it gave up on), a backoff is dashed, a lock wait
 * is thin. A lost version check is a cut, a commit a dot.
 */
export function rowAt(run: StrategyRun, writer: number, now: number): RowView {
  const past = run.events.filter((event) => event.writer === writer && event.t <= now);
  const outcome = (attempt: number) =>
    past.find(
      (event) =>
        event.attempt === attempt &&
        (event.kind === "commit" || event.kind === "conflict" || event.kind === "give-up"),
    );
  const gaveUp = past.find((event) => event.kind === "give-up");
  const spans: TimeSpan[] = run.segments
    .filter((segment) => segment.writer === writer && segment.start <= now)
    .toSorted((a, b) => a.start - b.start)
    .map((segment) => {
      const to = Math.min(segment.end, now);
      if (segment.phase === "backoff") return { from: segment.start, to, style: "dashed" };
      if (segment.phase === "waiting") return { from: segment.start, to, style: "thin" };
      const ended = outcome(segment.attempt);
      const lost = ended?.kind === "conflict" || ended?.kind === "give-up";
      const tone: Tone = gaveUp?.attempt === segment.attempt ? "fail" : lost ? "block" : "on";
      return { from: segment.start, to, tone };
    });
  const marks: TimeMark[] = past.flatMap((event): TimeMark[] => {
    if (event.kind === "conflict" && gaveUp?.attempt !== event.attempt)
      return [{ at: event.t, shape: "cut", tone: "block" }];
    if (event.kind === "give-up") return [{ at: event.t, shape: "cut", tone: "fail" }];
    if (event.kind === "commit") return [{ at: event.t, shape: "dot" }];
    return [];
  });
  const commit = past.find((event) => event.kind === "commit");
  const backingOff = run.segments.some(
    (segment) =>
      segment.writer === writer &&
      segment.phase === "backoff" &&
      segment.start <= now &&
      now < segment.end,
  );
  return {
    spans,
    marks,
    end: commit ? { kind: "commit", version: commit.version } : gaveUp ? { kind: "gave-up" } : null,
    tone: gaveUp ? "fail" : backingOff ? "block" : undefined,
  };
}

/* ---------- The retry loop: read, version-checked write, backoff ---------- */

export type LoopStep = 1 | 2 | 3;

export interface LoopView {
  /** The newest read: who read which version. */
  readonly read: { readonly writer: number; readonly version: number } | null;
  /**
   * The newest version-checked write: the version it expected (the one it read) and whether it
   * changed the row. `gaveUp` when it was the writer's last allowed attempt.
   */
  readonly write: {
    readonly writer: number;
    readonly expected: number;
    readonly ok: boolean;
    readonly version: number;
    readonly gaveUp: boolean;
  } | null;
  /** The newest backoff: after which failure, and how long (`retryDelayMs`). */
  readonly backoff: {
    readonly writer: number;
    readonly failures: number;
    readonly delayMs: number;
  } | null;
  /** The step of the newest of the three, for the ring. */
  readonly current: LoopStep | null;
}

/**
 * The three steps of `updateDocument` as the newest event of each kind left them at `now`.
 * Events at one instant run as the model orders them: write, then backoff, then read.
 */
export function loopAt(run: StrategyRun, now: number): LoopView {
  const past = run.events.filter((event) => event.t <= now);
  const reads = past.filter((event) => event.kind === "read");
  const writes = past.filter((event) => event.kind === "commit" || event.kind === "conflict");
  const backoffs = run.segments.filter(
    (segment) => segment.phase === "backoff" && segment.start <= now,
  );
  const read = reads.at(-1);
  const write = writes.at(-1);
  const backoff = backoffs.at(-1);
  const latest = [
    write ? { t: write.t, order: 0, step: 2 as const } : null,
    backoff ? { t: backoff.start, order: 1, step: 3 as const } : null,
    read ? { t: read.t, order: 2, step: 1 as const } : null,
  ]
    .filter((item) => item !== null)
    .toSorted((a, b) => a.t - b.t || a.order - b.order)
    .at(-1);
  const expected = write
    ? (past.find(
        (event) =>
          event.kind === "read" && event.writer === write.writer && event.attempt === write.attempt,
      )?.version ?? 0)
    : 0;
  return {
    read: read ? { writer: read.writer, version: read.version } : null,
    write: write
      ? {
          writer: write.writer,
          expected,
          ok: write.kind === "commit",
          version: write.version,
          gaveUp: past.some(
            (event) =>
              event.kind === "give-up" &&
              event.writer === write.writer &&
              event.attempt === write.attempt,
          ),
        }
      : null,
    backoff: backoff
      ? {
          writer: backoff.writer,
          failures: backoff.attempt,
          delayMs: backoff.end - backoff.start,
        }
      : null,
    current: latest?.step ?? null,
  };
}

/** The tone of a loop step's badge once it has happened. */
export function loopTone(view: LoopView, step: LoopStep): Tone {
  if (step === 1) return view.read ? "on" : "idle";
  if (step === 2) {
    if (!view.write) return "idle";
    if (view.write.ok) return "on";
    return view.write.gaveUp ? "fail" : "block";
  }
  return view.backoff ? "block" : "idle";
}

/* ---------- Statements, as the TypeScript example and the recorded runs send them ---------- */

/** The read of `updateDocument`, with the id the recorded runs use. */
export const READ_SQL = "SELECT body, version FROM documents WHERE id = 1";

/** The version-checked write of `updateDocument`, for a writer that read `version`. */
export function writeSql(version: number): string {
  return `UPDATE documents SET body = $2, version = version + 1 WHERE id = 1 AND version = ${version}`;
}

/** The same write broken where the stage wraps it. */
export function writeSqlLines(version: number): string[] {
  const text = writeSql(version);
  const set = text.indexOf(" version = version");
  const where = text.indexOf(" WHERE ");
  return [text.slice(0, set), text.slice(set + 1, where), text.slice(where + 1)];
}

/** The strong ETag `etag.go` gives a version, e.g. "v3" with its quotes. */
export function etag(version: number): string {
  return `"v${version}"`;
}

/* ---------- Recorded runs ---------- */

/**
 * The engines on which the losing version-checked write changed 0 rows without an error, at
 * each database's default isolation level, as "PostgreSQL 17.12".
 */
export function zeroRowEngines(data: VerifiedData): string[] {
  return (["postgresql", "mysql"] as const satisfies readonly Database[])
    .filter((db) =>
      (["committed-first", "in-flight"] as const).every(
        (scenario) =>
          conflictOf(findRun(data, { db, scenario, isolation: DEFAULT_ISOLATION[db] })).kind ===
          "zero-rows",
      ),
    )
    .map((db) => {
      const version = data.versions[db]?.image.split(":")[1] ?? "";
      return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
    });
}

/* ---------- Stage status ---------- */

export interface Progress {
  readonly commits: number;
  readonly gaveUp: number;
  readonly backingOff: number;
}

export function progressAt(run: StrategyRun, now: number): Progress {
  const past = run.events.filter((event) => event.t <= now);
  return {
    commits: past.filter((event) => event.kind === "commit").length,
    gaveUp: past.filter((event) => event.kind === "give-up").length,
    backingOff: run.segments.filter(
      (segment) => segment.phase === "backoff" && segment.start <= now && now < segment.end,
    ).length,
  };
}

/** Retries started and conflicts so far. */
export function countsAt(run: StrategyRun, now: number): { retries: number; conflicts: number } {
  const past = run.events.filter((event) => event.t <= now);
  return {
    retries: past.filter((event) => event.kind === "read" && event.attempt > 1).length,
    conflicts: past.filter((event) => event.kind === "conflict").length,
  };
}

/** How a finished run reads on an option dot: red if anyone gave up, amber if anyone retried. */
export function runTone(run: StrategyRun): Tone {
  if (run.summary.gaveUp > 0) return "fail";
  return run.summary.conflicts > 0 ? "block" : "on";
}

/* ---------- Thumbnail ---------- */

const THUMB_RUNS = simulate(THUMBNAIL_PARAMS);

/** The card loop: both lanes of THUMBNAIL_PARAMS, slowed like the stage, then held. */
export const THUMBNAIL_SCENARIO = {
  runs: THUMB_RUNS,
  /** The axis both lanes share: the later of the two ends. */
  axisMs: Math.max(axisEndMs(THUMB_RUNS.optimistic), axisEndMs(THUMB_RUNS.pessimistic)),
  playMs:
    Math.max(runEndMs(THUMB_RUNS.optimistic), runEndMs(THUMB_RUNS.pessimistic)) * SLOWDOWN + 200,
  holdMs: 2600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every write in and all six conflicts on the optimistic lane. */
  get stillAtMs() {
    return this.playMs;
  },
};

/** Model time at a point of the card loop. */
export function thumbnailNow(loopMs: number): number {
  return Math.min(loopMs, THUMBNAIL_SCENARIO.playMs) / SLOWDOWN;
}

/* ---------- Story: one recorded run, step by step ---------- */

export type RecordedSession = "T1" | "T2";

/** The short result under a badge once its step has run (or while it waits). */
export type RecordedNote =
  | { readonly kind: "version"; readonly version: number }
  | { readonly kind: "rows"; readonly affected: number }
  | { readonly kind: "wait" }
  | { readonly kind: "error"; readonly code: string };

export function recordedNote(step: RecordedStep, view: StepView): RecordedNote | null {
  if (view.kind === "pending" || view.kind === "skipped") return null;
  if (view.kind === "waiting") return { kind: "wait" };
  if (view.kind === "failed") return { kind: "error", code: step.errorCode || step.sqlstate };
  if (step.action.endsWith("read")) {
    const version = /version=(\d+)/.exec(step.rows)?.[1];
    return version ? { kind: "version", version: Number(version) } : null;
  }
  if (step.action.endsWith("write") && step.affected !== null)
    return { kind: "rows", affected: step.affected };
  return null;
}

/** A write that waited for the other session's lock, as far as it has got at `cursor`. */
export function recordedWait(
  run: RecordedRun,
  cursor: number,
  progress = 0,
): { readonly session: RecordedSession; readonly from: number; readonly to: number } | null {
  for (const [index, step] of run.steps.entries()) {
    const issued = index + 1;
    const finished = step.finishedAtStep;
    if (finished === null || issued > cursor) continue;
    const to = finished > cursor ? Math.min(finished, cursor + progress) : finished;
    return { session: step.session as RecordedSession, from: issued, to };
  }
  return null;
}

/** A version-checked write that changed the row but isn't committed yet, at `cursor`. */
export function uncommittedWrite(
  run: RecordedRun,
  cursor: number,
): { readonly session: RecordedSession; readonly version: number } | null {
  const committed = committedVersion(run, cursor);
  let pending: RecordedSession | null = null;
  run.steps.forEach((step, index) => {
    if (stepView(step, index, cursor).kind !== "done") return;
    if (step.action.endsWith("write") && step.affected === 1)
      pending = step.session as RecordedSession;
    if (
      (step.action.endsWith("commit") || step.action.endsWith("rollback")) &&
      pending === step.session
    )
      pending = null;
  });
  return pending ? { session: pending, version: committed + 1 } : null;
}

/** The version the final check read, e.g. 3 from "body=B version=3". */
export function finalVersion(run: RecordedRun): number {
  return Number(/version=(\d+)/.exec(run.final)?.[1] ?? 0);
}

/** How the run ended: how T2's first write lost, how long it waited, and the final version. */
export function recordedOutcome(run: RecordedRun): {
  readonly kind: "zero-rows" | "serialization-failure";
  readonly code: string;
  readonly waitedMs: number;
  readonly version: number;
} {
  const lost = losingWrite(run);
  return {
    kind: conflictOf(run).kind,
    code: lost.sqlstate,
    waitedMs: lost.finishedAtStep === null ? 0 : lost.waitedMs,
    version: finalVersion(run),
  };
}

/** The statement as the caption shows it: a write keeps only its version check. */
export function captionStatement(step: RecordedStep): string {
  if (step.action.endsWith("begin")) return step.statement.split(";")[0] ?? step.statement;
  const check = /WHERE id = 1 AND version = \d+/.exec(step.statement)?.[0];
  return check ? `UPDATE documents ... ${check}` : step.statement;
}

/* ---------- Story: the contention model ---------- */

/** The longest lock wait so far on the pessimistic lane, in model ms. */
export function longestWaitAt(run: StrategyRun, now: number): number {
  return Math.max(
    0,
    ...run.segments
      .filter((segment) => segment.phase === "waiting" && segment.start <= now)
      .map((segment) => Math.min(segment.end, now) - segment.start),
  );
}
