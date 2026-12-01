/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: counter x = 10. T1 and T2 both run at REPEATABLE READ, both read 10 and each writes
 *   its read + 1.
 * - Event: T2's write waits for T1's row lock; T1 commits.
 * - Notice: the loop plays the same history on PostgreSQL, then on MySQL. PostgreSQL rolls T2
 *   back with 40001 (x = 11, T2 must retry); MySQL InnoDB lets T2 commit and x stays 11, so one
 *   increment is lost. Same level name, different guarantee.
 */

import {
  findRun,
  frameAt,
  outcomeOf,
  type Database,
  type Frame,
  type Outcome,
  type RecordedRun,
  type VerifiedData,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import { VERIFIED } from "@/entities/pattern/catalog/isolation-levels/verifiedRuns";
import { ISOLATION_LEVELS, type IsolationLevel } from "@/snippets/isolation-levels/isolationLevels";

/**
 * Isolation levels simulation: two transactions run one recorded history at the chosen
 * database and level. Every step result is a recorded run on postgres:17.12 or mysql:8.4.13
 * (research/verify/isolation-levels/results.tsv); transactions were started with
 * beginStatements() from the TypeScript example. The model only replays them.
 */

export { ISOLATION_LEVELS, type IsolationLevel };
export type { Database, Frame, Outcome };

/**
 * The anomalies, each the shortest two-transaction history for a phenomenon of Berenson et al.
 * 1995. phantom-locking-read is P3 with T1 rereading through SELECT ... FOR SHARE.
 */
export const ANOMALIES = [
  { id: "dirty-write", berenson: "P0" },
  { id: "dirty-read", berenson: "P1" },
  { id: "non-repeatable-read", berenson: "P2" },
  { id: "phantom", berenson: "P3" },
  { id: "phantom-locking-read", berenson: "P3" },
  { id: "read-skew", berenson: "A5A" },
  { id: "lost-update", berenson: "P4" },
  { id: "write-skew", berenson: "A5B" },
] as const;
export type Anomaly = (typeof ANOMALIES)[number]["id"];

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];

/**
 * Controls, named after the real settings: the level is what `transaction_isolation`
 * (MySQL) or `default_transaction_isolation` (PostgreSQL) sets, or what BEGIN names.
 */
export interface SimulationParams {
  readonly db: Database;
  readonly transactionIsolation: IsolationLevel;
  readonly anomaly: Anomaly;
}

export const DEFAULT_PARAMS: SimulationParams = {
  db: "postgresql",
  transactionIsolation: "READ COMMITTED",
  anomaly: "lost-update",
};

/** Each product's default level (PostgreSQL 17 and MySQL 8.4 docs). */
export const DEFAULT_LEVEL: Readonly<Record<Database, IsolationLevel>> = {
  postgresql: "READ COMMITTED",
  mysql: "REPEATABLE READ",
};

export function runFor(params: SimulationParams, data: VerifiedData = VERIFIED): RecordedRun {
  return findRun(data, {
    db: params.db,
    scenario: params.anomaly,
    isolation: params.transactionIsolation,
  });
}

/** The stage at one tick: `cursor` steps issued. */
export function simulate(params: SimulationParams, cursor: number): Frame {
  return frameAt(runFor(params), cursor);
}

/** The centrepiece table: outcome per level and anomaly for one database, from the runs. */
export function matrix(
  db: Database,
  data: VerifiedData = VERIFIED,
): Readonly<Record<IsolationLevel, Readonly<Record<Anomaly, Outcome>>>> {
  const row = (isolation: IsolationLevel) =>
    Object.fromEntries(
      ANOMALIES.map(({ id }) => [id, outcomeOf(findRun(data, { db, scenario: id, isolation }))]),
    ) as Record<Anomaly, Outcome>;
  return Object.fromEntries(ISOLATION_LEVELS.map((level) => [level, row(level)])) as Record<
    IsolationLevel,
    Record<Anomaly, Outcome>
  >;
}

export const THUMBNAIL = {
  anomaly: "lost-update",
  transactionIsolation: "REPEATABLE READ",
  /** One step every 700 ms, then the result stays for 2.4 s; PostgreSQL first, then MySQL. */
  dbs: ["postgresql", "mysql"],
  stepMs: 700,
  holdMs: 2400,
  stepCount: 8,
  get passMs() {
    return this.stepMs * this.stepCount + this.holdMs;
  },
  get periodMs() {
    return this.passMs * this.dbs.length;
  },
  /** Reduced motion: the end of the MySQL pass, with the lost update on screen. */
  get stillAtMs() {
    return this.passMs + this.stepMs * this.stepCount + 100;
  },
} as const;

/** Which database and how many steps the thumbnail shows at `timeMs` in its loop. */
export function thumbnailAt(timeMs: number): { readonly db: Database; readonly cursor: number } {
  const time = ((timeMs % THUMBNAIL.periodMs) + THUMBNAIL.periodMs) % THUMBNAIL.periodMs;
  const pass = Math.floor(time / THUMBNAIL.passMs);
  const db = THUMBNAIL.dbs[pass] ?? "postgresql";
  const cursor = Math.min(
    THUMBNAIL.stepCount,
    Math.floor((time - pass * THUMBNAIL.passMs) / THUMBNAIL.stepMs),
  );
  return { db, cursor };
}
