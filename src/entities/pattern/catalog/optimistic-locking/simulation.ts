import {
  applyIfVersion,
  retryDelayMs,
  type Versioned,
} from "@/snippets/optimistic-locking/optimisticLocking";
import { createRng } from "@/shared/sim/rng";

/*
 * Thumbnail scenario (THUMBNAIL_PARAMS below), two lanes side by side on the same arrivals:
 * - Start: version 1. Four writers arrive within 100 ms; each reads, works for thinkMs = 200 ms
 *   and writes once.
 * - Optimistic lane: the first write wins (version 2); the other three find the version moved,
 *   back off and read again, and some of them collide again.
 * - Pessimistic lane: the first writer locks; the other three queue and run one after another.
 * - Notice: optimistic throws away work as conflicts pile up; pessimistic throws nothing away but
 *   everyone waits in line.
 */

/**
 * Optimistic locking simulation, in two parts.
 *
 * 1. Recorded runs (verifiedRuns.ts, from research/verify/optimistic-locking/results.tsv): two
 *    sessions on real PostgreSQL 17 and MySQL 8.4 read version 1 and both write with
 *    `UPDATE ... WHERE id = 1 AND version = 1`. Replayed step by step like the pessimistic entry.
 *
 * 2. A contention model, not a recording: N writers update one record once each, either
 *    optimistically (read, think, compare-and-set with `applyIfVersion`, back off with
 *    `retryDelayMs` on conflict, the same functions as the TypeScript example) or pessimistically
 *    (queue for the lock, hold it while thinking, write, release). Same seeded arrivals for both.
 *    Numbers from it describe this model only, not a database.
 *
 * Model rules:
 * - Time is in ms. Reads and writes take no time; "think" is the work between read and write.
 * - Events at the same instant run in this order: writes, then lock releases, then reads; ties
 *   between writers go to the lower writer id.
 * - Optimistic: a writer that has failed `maxAttempts` times gives up.
 * - Pessimistic: one FIFO lock; the holder thinks for thinkMs, writes and releases at once.
 */

// ---------------------------------------------------------------------------------------------
// 1. Recorded runs

export type Database = "postgresql" | "mysql";
export type Isolation = "READ COMMITTED" | "REPEATABLE READ";
/** committed-first: T1 commits before T2 writes. in-flight: T2 writes while T1 is uncommitted. */
export type RecordedScenario = "committed-first" | "in-flight";

export const DEFAULT_ISOLATION: Readonly<Record<Database, Isolation>> = {
  postgresql: "READ COMMITTED",
  mysql: "REPEATABLE READ",
};

export interface RecordedStep {
  readonly session: string;
  /** begin, read, write, commit, rollback, or retry-begin / retry-read / retry-write / retry-commit. */
  readonly action: string;
  readonly statement: string;
  /** ok, error or skipped. */
  readonly result: string;
  /** What a read returned, e.g. "body=draft version=1". */
  readonly rows: string;
  /** Rows a write changed: 1 = the version matched, 0 = another writer got there first. */
  readonly affected: number | null;
  readonly sqlstate: string;
  /** MySQL error number; empty for PostgreSQL. */
  readonly errorCode: string;
  readonly message: string;
  readonly issuedMs: number;
  readonly waitedMs: number;
  /** Set when the statement finished during a later step (it waited for a row lock until then). */
  readonly finishedAtStep: number | null;
}

export interface RecordedRun {
  readonly db: string;
  readonly image: string;
  readonly scenario: string;
  readonly isolation: string;
  readonly steps: readonly RecordedStep[];
  /** The document after both sessions ended, e.g. "body=B version=3". */
  readonly final: string;
}

export interface VerifiedData {
  readonly date: string;
  readonly versions: Readonly<Record<string, { readonly image: string; readonly version: string }>>;
  readonly runs: readonly RecordedRun[];
}

export interface RunKey {
  readonly db: Database;
  readonly scenario: RecordedScenario;
  readonly isolation: Isolation;
}

export function findRun(data: VerifiedData, key: RunKey): RecordedRun {
  const run = data.runs.find(
    (item) =>
      item.db === key.db && item.scenario === key.scenario && item.isolation === key.isolation,
  );
  if (!run) throw new Error(`no recorded run for ${JSON.stringify(key)}`);
  return run;
}

/** T2's first write: the one that loses. */
export function losingWrite(run: RecordedRun): RecordedStep & { readonly step: number } {
  const index = run.steps.findIndex((step) => step.session === "T2" && step.action === "write");
  const step = run.steps[index];
  if (!step) throw new Error(`run ${run.db}/${run.scenario} has no T2 write`);
  return { ...step, step: index + 1 };
}

/**
 * How T2's version-checked write lost:
 * - zero-rows: the UPDATE ran and changed 0 rows (no error; the caller must check)
 * - serialization-failure: PostgreSQL REPEATABLE READ raised 40001 instead
 * Either way `waited` says whether it first waited for T1's uncommitted write.
 */
export function conflictOf(run: RecordedRun): {
  readonly kind: "zero-rows" | "serialization-failure";
  readonly waited: boolean;
} {
  const step = losingWrite(run);
  return {
    kind: step.result === "error" ? "serialization-failure" : "zero-rows",
    waited: step.finishedAtStep !== null,
  };
}

export type StepView =
  | { readonly kind: "pending" }
  | { readonly kind: "waiting" }
  | { readonly kind: "done" }
  | { readonly kind: "failed" }
  | { readonly kind: "skipped" };

export function stepView(step: RecordedStep, index: number, cursor: number): StepView {
  const issuedAt = index + 1;
  if (issuedAt > cursor) return { kind: "pending" };
  if ((step.finishedAtStep ?? issuedAt) > cursor) return { kind: "waiting" };
  if (step.result === "skipped") return { kind: "skipped" };
  return { kind: step.result === "error" ? "failed" : "done" };
}

/** The committed document version a new reader would see after `cursor` steps. */
export function committedVersion(run: RecordedRun, cursor: number): number {
  let committed = 1;
  const pending: Partial<Record<string, number>> = {};
  run.steps.forEach((step, index) => {
    if (stepView(step, index, cursor).kind !== "done") return;
    if (step.action.endsWith("write") && step.affected === 1) pending[step.session] = 1;
    if (step.action.endsWith("commit") && pending[step.session]) {
      committed += 1;
      pending[step.session] = 0;
    }
  });
  return committed;
}

// ---------------------------------------------------------------------------------------------
// 2. Contention model

export type Strategy = "optimistic" | "pessimistic";

export interface ContentionParams {
  /** Writers, each updating the record once. */
  readonly writers: number;
  /** Writers arrive at seeded random times in [0, arrivalSpreadMs). */
  readonly arrivalSpreadMs: number;
  /** Work between read and write (optimistic) or while holding the lock (pessimistic). */
  readonly thinkMs: number;
  /** RetryOptions of the TypeScript example. */
  readonly maxAttempts: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly seed: number;
}

export const DEFAULT_PARAMS: ContentionParams = {
  writers: 4,
  arrivalSpreadMs: 100,
  thinkMs: 200,
  maxAttempts: 5,
  baseDelayMs: 50,
  maxDelayMs: 1000,
  seed: 7,
};

export const THUMBNAIL_PARAMS: ContentionParams = DEFAULT_PARAMS;

export type Phase = "idle" | "thinking" | "backoff" | "waiting" | "holding" | "done" | "gave-up";

/** A stretch of time one writer spends in one phase. `attempt` counts from 1. */
export interface Segment {
  readonly writer: number;
  readonly phase: "thinking" | "backoff" | "waiting" | "holding";
  readonly start: number;
  readonly end: number;
  readonly attempt: number;
}

export type EventKind = "read" | "commit" | "conflict" | "give-up" | "lock" | "unlock";

export interface SimEvent {
  readonly t: number;
  readonly writer: number;
  readonly kind: EventKind;
  /** Record version after the event (for read: the version read). */
  readonly version: number;
  readonly attempt: number;
}

export interface Summary {
  readonly commits: number;
  readonly conflicts: number;
  /** Attempts after the first, over all writers. */
  readonly retries: number;
  readonly gaveUp: number;
  /** Think time spent on attempts that ended in a conflict. */
  readonly wastedMs: number;
  /** Longest time a writer waited for the lock (pessimistic only; 0 for optimistic). */
  readonly maxWaitMs: number;
  /** Mean time from arrival to commit or give-up. */
  readonly meanLatencyMs: number;
  /** From the first arrival to the last commit or give-up. */
  readonly makespanMs: number;
}

export interface StrategyRun {
  readonly strategy: Strategy;
  readonly arrivals: readonly number[];
  readonly segments: readonly Segment[];
  readonly events: readonly SimEvent[];
  readonly summary: Summary;
}

/** Seeded arrival times, sorted, one per writer. */
export function arrivalsFor(params: ContentionParams): number[] {
  const random = createRng(params.seed);
  return Array.from({ length: params.writers }, () =>
    Math.floor(random() * params.arrivalSpreadMs),
  ).sort((a, b) => a - b);
}

type Pending = {
  readonly t: number;
  readonly order: number;
  readonly writer: number;
  readonly run: () => void;
};

/** A tiny event queue: by time, then by `order` (write 0, unlock 1, read 2), then writer. */
function eventLoop() {
  const queue: Pending[] = [];
  return {
    at(t: number, order: number, writer: number, run: () => void) {
      queue.push({ t, order, writer, run });
    },
    drain() {
      while (queue.length > 0) {
        queue.sort((a, b) => a.t - b.t || a.order - b.order || a.writer - b.writer);
        queue.shift()?.run();
      }
    },
  };
}

function summarize(
  arrivals: readonly number[],
  events: readonly SimEvent[],
  segments: readonly Segment[],
): Summary {
  const finished = events.filter((event) => event.kind === "commit" || event.kind === "give-up");
  const latency = finished.map((event) => event.t - (arrivals[event.writer] ?? 0));
  const conflicts = events.filter((event) => event.kind === "conflict");
  const waits = segments.filter((segment) => segment.phase === "waiting");
  return {
    commits: events.filter((event) => event.kind === "commit").length,
    conflicts: conflicts.length,
    retries: events.filter((event) => event.kind === "read" && event.attempt > 1).length,
    gaveUp: events.filter((event) => event.kind === "give-up").length,
    wastedMs: segments
      .filter(
        (segment) =>
          segment.phase === "thinking" &&
          conflicts.some((c) => c.writer === segment.writer && c.attempt === segment.attempt),
      )
      .reduce((sum, segment) => sum + segment.end - segment.start, 0),
    maxWaitMs: Math.max(0, ...waits.map((segment) => segment.end - segment.start)),
    meanLatencyMs:
      latency.length === 0 ? 0 : Math.round(latency.reduce((a, b) => a + b, 0) / latency.length),
    makespanMs:
      finished.length === 0
        ? 0
        : Math.max(...finished.map((event) => event.t)) - (arrivals[0] ?? 0),
  };
}

export function simulateOptimistic(params: ContentionParams): StrategyRun {
  const arrivals = arrivalsFor(params);
  // Backoff jitter has its own stream so arrivals stay the same as in the pessimistic lane.
  const random = createRng(params.seed + 1);
  const loop = eventLoop();
  const events: SimEvent[] = [];
  const segments: Segment[] = [];
  let record: Versioned<number> = { value: 0, version: 1 };

  const read = (writer: number, t: number, attempt: number) => {
    const seen = record.version;
    events.push({ t, writer, kind: "read", version: seen, attempt });
    const writeAt = t + params.thinkMs;
    segments.push({ writer, phase: "thinking", start: t, end: writeAt, attempt });
    loop.at(writeAt, 0, writer, () => {
      const next = applyIfVersion(record, seen, (value) => value + 1);
      if (next) {
        record = next;
        events.push({ t: writeAt, writer, kind: "commit", version: record.version, attempt });
        return;
      }
      events.push({ t: writeAt, writer, kind: "conflict", version: record.version, attempt });
      if (attempt >= params.maxAttempts) {
        events.push({ t: writeAt, writer, kind: "give-up", version: record.version, attempt });
        return;
      }
      const delay = retryDelayMs(attempt, params, random);
      segments.push({ writer, phase: "backoff", start: writeAt, end: writeAt + delay, attempt });
      loop.at(writeAt + delay, 2, writer, () => read(writer, writeAt + delay, attempt + 1));
    });
  };

  arrivals.forEach((t, writer) => loop.at(t, 2, writer, () => read(writer, t, 1)));
  loop.drain();
  return {
    strategy: "optimistic",
    arrivals,
    segments,
    events,
    summary: summarize(arrivals, events, segments),
  };
}

export function simulatePessimistic(params: ContentionParams): StrategyRun {
  const arrivals = arrivalsFor(params);
  const loop = eventLoop();
  const events: SimEvent[] = [];
  const segments: Segment[] = [];
  const queue: { writer: number; since: number }[] = [];
  let holder: number | null = null;
  let version = 1;

  const acquire = (writer: number, since: number, t: number) => {
    holder = writer;
    if (t > since) segments.push({ writer, phase: "waiting", start: since, end: t, attempt: 1 });
    events.push({ t, writer, kind: "lock", version, attempt: 1 });
    events.push({ t, writer, kind: "read", version, attempt: 1 });
    const writeAt = t + params.thinkMs;
    segments.push({ writer, phase: "holding", start: t, end: writeAt, attempt: 1 });
    loop.at(writeAt, 0, writer, () => {
      version += 1;
      events.push({ t: writeAt, writer, kind: "commit", version, attempt: 1 });
      loop.at(writeAt, 1, writer, () => {
        events.push({ t: writeAt, writer, kind: "unlock", version, attempt: 1 });
        holder = null;
        const next = queue.shift();
        if (next) acquire(next.writer, next.since, writeAt);
      });
    });
  };

  arrivals.forEach((t, writer) =>
    loop.at(t, 2, writer, () => {
      if (holder === null && queue.length === 0) acquire(writer, t, t);
      else queue.push({ writer, since: t });
    }),
  );
  loop.drain();
  return {
    strategy: "pessimistic",
    arrivals,
    segments,
    events,
    summary: summarize(arrivals, events, segments),
  };
}

export function simulate(params: ContentionParams): Readonly<Record<Strategy, StrategyRun>> {
  return { optimistic: simulateOptimistic(params), pessimistic: simulatePessimistic(params) };
}

export interface WriterView {
  readonly writer: number;
  readonly phase: Phase;
  readonly attempt: number;
}

export interface Frame {
  readonly t: number;
  readonly writers: readonly WriterView[];
  /** Committed record version at t. */
  readonly version: number;
  readonly commits: number;
  readonly conflicts: number;
  /** The lock holder (pessimistic), or null. */
  readonly holder: number | null;
}

/** What the stage draws at time `t`. */
export function frameAt(run: StrategyRun, t: number): Frame {
  const past = run.events.filter((event) => event.t <= t);
  const writers = run.arrivals.map((arrival, writer): WriterView => {
    const ended = past.find(
      (event) => event.writer === writer && (event.kind === "commit" || event.kind === "give-up"),
    );
    const attempt = Math.max(
      1,
      ...past.filter((event) => event.writer === writer).map((event) => event.attempt),
    );
    if (ended) return { writer, phase: ended.kind === "commit" ? "done" : "gave-up", attempt };
    if (t < arrival) return { writer, phase: "idle", attempt };
    const segment = run.segments.find(
      (item) => item.writer === writer && item.start <= t && t < item.end,
    );
    return { writer, phase: segment?.phase ?? "idle", attempt };
  });
  const commits = past.filter((event) => event.kind === "commit");
  const holder = run.segments.find(
    (item) => item.phase === "holding" && item.start <= t && t < item.end,
  );
  return {
    t,
    writers,
    version: 1 + commits.length,
    commits: commits.length,
    conflicts: past.filter((event) => event.kind === "conflict").length,
    holder: holder?.writer ?? null,
  };
}

/** Summaries for each writer count, for the "as contention rises" chart. */
export function sweep(
  params: ContentionParams,
  writerCounts: readonly number[],
): { readonly writers: number; readonly optimistic: Summary; readonly pessimistic: Summary }[] {
  return writerCounts.map((writers) => {
    const both = simulate({ ...params, writers });
    return { writers, optimistic: both.optimistic.summary, pessimistic: both.pessimistic.summary };
  });
}
