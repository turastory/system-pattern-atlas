/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: x = 10. On PostgreSQL REPEATABLE READ, T1 and T2 each take a snapshot and read 10.
 * - Event: T1 writes 11; T2 tries to write 11 too and waits for T1's row lock; T1 commits.
 * - Notice: T2's write fails with 40001 "could not serialize access due to concurrent update"
 *   (first-updater-wins). x ends at 11 with one committed increment and T2 left to retry.
 */

import {
  findRun,
  frameAt,
  sessionState,
  stepView,
  type Database,
  type Frame,
  type RecordedRun,
  type SessionState,
  type VerifiedData,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import { VERIFIED } from "@/entities/pattern/catalog/snapshot-isolation/verifiedRuns";

/**
 * Snapshot isolation simulation: transactions replay a history recorded on postgres:17.12 or
 * mysql:8.4.13 (research/verify/snapshot-isolation/results.tsv). The model adds two views the
 * stage draws on top of the steps: when each transaction's snapshot was taken, and the versions
 * of rows x and y that writes created.
 */

export type { Database, Frame };

export const LEVELS = ["READ COMMITTED", "REPEATABLE READ", "SERIALIZABLE"] as const;
export type Level = (typeof LEVELS)[number];

export const SCENARIOS = [
  /** Both read x, both write read + 1; T2 writes while T1's write is open; T1 commits. */
  "update-conflict-commit",
  /** The same, but T1 rolls back. */
  "update-conflict-rollback",
  /** T1 has already committed when T2 writes. */
  "update-after-commit",
  /** Both write v = v + 1 instead of a value computed from their snapshot. */
  "increment-conflict",
  /** T2 commits after T1's BEGIN but before T1's first read; T3 commits after it. */
  "snapshot-start",
  /** Fekete, O'Neil and O'Neil 2004, Example 1.3, with three transactions. */
  "read-only-anomaly",
] as const;
export type Scenario = (typeof SCENARIOS)[number];

/**
 * Controls, named after the real settings: the level is what BEGIN ISOLATION LEVEL,
 * `default_transaction_isolation` (PostgreSQL) or `transaction_isolation` (MySQL) sets.
 */
export interface SimulationParams {
  readonly db: Database;
  readonly transactionIsolation: Level;
  readonly scenario: Scenario;
}

export const DEFAULT_PARAMS: SimulationParams = {
  db: "postgresql",
  transactionIsolation: "REPEATABLE READ",
  scenario: "update-conflict-commit",
};

export function runFor(params: SimulationParams, data: VerifiedData = VERIFIED): RecordedRun {
  return findRun(data, {
    db: params.db,
    scenario: params.scenario,
    isolation: params.transactionIsolation,
  });
}

/**
 * Which rows a plain SELECT sees, from the product docs:
 * - statement: a new snapshot for every statement (READ COMMITTED in both products)
 * - transaction: one snapshot for the whole transaction (PostgreSQL REPEATABLE READ and
 *   SERIALIZABLE, InnoDB REPEATABLE READ)
 * - locking: the latest committed rows, read with shared locks (InnoDB SERIALIZABLE turns plain
 *   SELECT into SELECT ... FOR SHARE inside a transaction)
 */
export type ReadView = "statement" | "transaction" | "locking";

export function readViewOf(db: Database, level: Level): ReadView {
  if (level === "READ COMMITTED") return "statement";
  if (db === "mysql" && level === "SERIALIZABLE") return "locking";
  return "transaction";
}

const CONTROL = new Set(["begin", "commit", "rollback"]);

/**
 * The step at which a transaction's snapshot was taken, or null when it has none yet (or reads
 * without one). PostgreSQL takes it at the first statement after BEGIN; InnoDB at the first
 * consistent read. Neither takes it at BEGIN.
 */
export function snapshotStep(run: RecordedRun, session: string, cursor: number): number | null {
  if (readViewOf(run.db as Database, run.isolation as Level) !== "transaction") return null;
  const index = run.steps.findIndex(
    (step, at) =>
      step.session === session &&
      (run.db === "postgresql" ? !CONTROL.has(step.action) : step.action === "read") &&
      stepView(step, at, cursor).kind !== "pending",
  );
  return index === -1 ? null : index + 1;
}

export type VersionStatus = "uncommitted" | "committed" | "rolled-back";

/** A version of a row created by a write, as of the cursor. */
export interface RowVersion {
  readonly step: number;
  readonly session: string;
  /** The row written: x, or y in the read-only anomaly. */
  readonly row: string;
  /** The value written when the statement names it (SET v = 11); null for v = v + 1. */
  readonly value: number | null;
  readonly status: VersionStatus;
}

function versionStatus(state: SessionState): VersionStatus {
  if (state === "committed") return "committed";
  if (state === "rolled-back" || state === "aborted") return "rolled-back";
  return "uncommitted";
}

/** Row versions created by writes that have finished by the cursor, in step order. */
export function versionsAt(run: RecordedRun, cursor: number): readonly RowVersion[] {
  return run.steps.flatMap((step, index) => {
    if (step.action !== "write" || stepView(step, index, cursor).kind !== "done") return [];
    const named = /SET (?:v|balance) = (-?\d+)/.exec(step.statement);
    const row = /WHERE (?:k|id) = '(\w+)'/.exec(step.statement)?.[1] ?? "x";
    return [
      {
        step: index + 1,
        session: step.session,
        row,
        value: named ? Number(named[1]) : null,
        status: versionStatus(sessionState(run, step.session, cursor)),
      },
    ];
  });
}

export interface SnapshotFrame extends Frame {
  readonly readView: ReadView;
  readonly snapshots: readonly { readonly session: string; readonly takenAtStep: number | null }[];
  readonly versions: readonly RowVersion[];
}

/** The stage at one tick: `cursor` steps issued. */
export function simulate(params: SimulationParams, cursor: number): SnapshotFrame {
  const run = runFor(params);
  const frame = frameAt(run, cursor);
  return {
    ...frame,
    readView: readViewOf(params.db, params.transactionIsolation),
    snapshots: frame.sessions.map(({ name }) => ({
      session: name,
      takenAtStep: snapshotStep(run, name, frame.cursor),
    })),
    versions: versionsAt(run, frame.cursor),
  };
}

export const THUMBNAIL = {
  params: {
    db: "postgresql",
    transactionIsolation: "REPEATABLE READ",
    scenario: "update-conflict-commit",
  } satisfies SimulationParams,
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  stepCount: 8,
  get periodMs() {
    return this.stepMs * this.stepCount + this.holdMs;
  },
  /** Reduced motion: the end, with T2's write rejected. */
  get stillAtMs() {
    return this.stepMs * this.stepCount + 100;
  },
} as const;

/** Steps issued at `timeMs` in the thumbnail loop (0..stepCount). */
export function thumbnailCursor(timeMs: number): number {
  const time = ((timeMs % THUMBNAIL.periodMs) + THUMBNAIL.periodMs) % THUMBNAIL.periodMs;
  return Math.min(THUMBNAIL.stepCount, Math.floor(time / THUMBNAIL.stepMs));
}
