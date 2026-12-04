/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: accounts x = 50 and y = 50, sum 100. PostgreSQL READ COMMITTED.
 * - Event: T1 reads x = 50. T2 moves 10 from x to y and commits. T1 then reads y = 60.
 * - Notice: T1's sum is 110, a total that no committed state ever had (50 + 50, then 40 + 60).
 */

import {
  findRun,
  sessionState,
  stepView,
  type Database,
  type RecordedRun,
  type VerifiedData,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import { VERIFIED } from "@/entities/pattern/catalog/read-skew/verifiedRuns";

/**
 * Read skew simulation: two transactions replay a history recorded on postgres:17.12 or
 * mysql:8.4.13 (research/verify/read-skew/results.tsv). Every step result is a recorded run;
 * the model only replays it and adds what the stage draws: the committed balances, T2's
 * uncommitted writes, and what T1 has read so far.
 */

export type { Database };

export const LEVELS = ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"] as const;
export type Level = (typeof LEVELS)[number];

export const SCENARIOS = [
  /** A5A: T1 reads x, T2 moves 10 from x to y and commits, T1 reads y. */
  "two-reads",
  /** The same, but T1 reads y with SELECT ... FOR SHARE. */
  "locking-read",
  /** T1 reads x and y with SELECT ... FOR SHARE before T2 writes; T2 waits for T1. */
  "lock-first",
] as const;
export type Scenario = (typeof SCENARIOS)[number];

/**
 * Controls, named after the real settings: the level is what BEGIN ISOLATION LEVEL (PostgreSQL)
 * or SET TRANSACTION ISOLATION LEVEL (MySQL) names.
 */
export interface SimulationParams {
  readonly db: Database;
  readonly transactionIsolation: Level;
  readonly scenario: Scenario;
}

export function runFor(params: SimulationParams, data: VerifiedData = VERIFIED): RecordedRun {
  return findRun(data, {
    db: params.db,
    scenario: params.scenario,
    isolation: params.transactionIsolation,
  });
}

/** Both accounts start at 50; every committed state adds up to 100. */
export const START = { x: 50, y: 50 } as const;
export const TOTAL = 100;

export type Account = "x" | "y";

/** The account a statement names (`WHERE id = 'x'`). */
export function accountOf(statement: string): Account | null {
  const id = /WHERE id = '([xy])'/.exec(statement)?.[1];
  return id === "x" || id === "y" ? id : null;
}

/** The change a transfer statement makes: -10 for `balance - 10`, +10 for `balance + 10`. */
export function deltaOf(statement: string): number {
  const match = /balance ([+-]) (\d+)/.exec(statement);
  if (!match) return 0;
  return (match[1] === "-" ? -1 : 1) * Number(match[2]);
}

export interface AccountView {
  readonly id: Account;
  /** The committed balance after `cursor` steps. */
  readonly committed: number;
  /** T2's balance not yet committed, or null. */
  readonly pending: number | null;
}

/** Committed balances and T2's uncommitted writes after `cursor` steps. */
export function accountsAt(run: RecordedRun, cursor: number): readonly AccountView[] {
  const writer = sessionState(run, "T2", cursor);
  return (["x", "y"] as const).map((id) => {
    const delta = run.steps.reduce(
      (sum, step, index) =>
        step.action === "write" &&
        accountOf(step.statement) === id &&
        stepView(step, index, cursor).kind === "done"
          ? sum + deltaOf(step.statement)
          : sum,
      0,
    );
    const changed = START[id] + delta;
    if (delta === 0) return { id, committed: START[id], pending: null };
    if (writer === "committed") return { id, committed: changed, pending: null };
    return { id, committed: START[id], pending: changed };
  });
}

export interface ReaderView {
  /** What T1 read for each account so far, or null. */
  readonly x: number | null;
  readonly y: number | null;
  /** x + y once both reads returned; null before. */
  readonly sum: number | null;
  /** T1 was rolled back before it read both. */
  readonly failed: boolean;
}

/** What T1 has read after `cursor` steps. */
export function readerAt(run: RecordedRun, cursor: number): ReaderView {
  const value = (id: Account) => {
    const index = run.steps.findIndex(
      (step) => step.session === "T1" && step.action === "read" && accountOf(step.statement) === id,
    );
    const step = run.steps[index];
    if (!step || stepView(step, index, cursor).kind !== "done") return null;
    return Number(step.value);
  };
  const [x, y] = [value("x"), value("y")];
  return {
    x,
    y,
    sum: x !== null && y !== null ? x + y : null,
    failed: sessionState(run, "T1", cursor) === "aborted",
  };
}

export const THUMBNAIL = {
  params: {
    db: "postgresql",
    transactionIsolation: "READ COMMITTED",
    scenario: "two-reads",
  } satisfies SimulationParams,
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  stepCount: 8,
  get periodMs() {
    return this.stepMs * this.stepCount + this.holdMs;
  },
  /** Reduced motion: the end, with T1's sum at 110. */
  get stillAtMs() {
    return this.stepMs * this.stepCount + 100;
  },
} as const;

/** Steps issued at `timeMs` in the thumbnail loop (0..stepCount). */
export function thumbnailCursor(timeMs: number): number {
  const time = ((timeMs % THUMBNAIL.periodMs) + THUMBNAIL.periodMs) % THUMBNAIL.periodMs;
  return Math.min(THUMBNAIL.stepCount, Math.floor(time / THUMBNAIL.stepMs));
}
