/*
 * Thumbnail scenario (THUMBNAIL_KEY below): MySQL 8.4.13, "mysql-queue".
 * - Start: transaction A read the orders table and stays open, holding a SHARED_READ
 *   metadata lock until it commits.
 * - Event: B sends ALTER TABLE ... ALGORITHM=INSTANT and waits for its EXCLUSIVE lock; C's
 *   SELECT and D's UPDATE arrive after it and wait too.
 * - Notice: three sessions wait on one idle transaction; when A commits at 3 s, all three finish
 *   within a few milliseconds.
 */

/**
 * Metadata lock simulation. Every run is a recorded run on a real MySQL 8.4 or PostgreSQL 17
 * server (research/verify/metadata-lock/results.tsv, turned into verifiedRuns.ts); this module
 * replays it as one row per session on a time axis.
 *
 * Sessions: A starts a transaction, reads orders and stays open until its COMMIT. B runs the
 * DDL. C (a SELECT) and D (an UPDATE) are ordinary queries that arrive after B. Times are ms
 * since the run started.
 *
 * Scenarios:
 * - mysql-queue:       B is ALTER TABLE ... ADD COLUMN, ALGORITHM=INSTANT; A commits at 3 s.
 * - mysql-timeout:     the same with SESSION lock_wait_timeout = 2 for B; A commits at 4 s.
 * - mysql-inplace-end: B builds an index (ALGORITHM=INPLACE, LOCK=NONE) on 3,000,000 rows; A
 *                      reads during the build and stays open until 12 s; D updates during the
 *                      build; C arrives once B waits for its exclusive lock at the end.
 * - pg-queue:          PostgreSQL, B is ALTER TABLE ... ADD COLUMN; A commits at 3 s.
 * - pg-lock-timeout:   the same with lock_timeout = '2s' for B; A commits at 4 s.
 */

import { VERIFIED } from "@/entities/pattern/catalog/metadata-lock/verifiedRuns";

export type Scenario =
  "mysql-queue" | "mysql-timeout" | "mysql-inplace-end" | "pg-queue" | "pg-lock-timeout";

export type SessionName = "A" | "B" | "C" | "D";

export interface Params {
  readonly scenario: Scenario;
  /** Sessions to show; all four when left out. */
  readonly sessions?: readonly SessionName[];
}

export const SCENARIOS: readonly Scenario[] = [
  "mysql-queue",
  "mysql-timeout",
  "mysql-inplace-end",
  "pg-queue",
  "pg-lock-timeout",
];

export type Database = "mysql" | "postgresql";

export function databaseOf(scenario: Scenario): Database {
  return scenario.startsWith("pg-") ? "postgresql" : "mysql";
}

/** "MySQL 8.4.13" or "PostgreSQL 17.12", from the recorded version strings. */
export function engineOf(scenario: Scenario): string {
  if (databaseOf(scenario) === "mysql") return `MySQL ${VERIFIED.versions?.mysql ?? ""}`;
  const version = /PostgreSQL (\d+\.\d+)/.exec(VERIFIED.versions?.postgresql ?? "")?.[1] ?? "";
  return `PostgreSQL ${version}`;
}

/** What a session was doing over a stretch of the run. */
export type Activity = "holding" | "running" | "waiting";

export interface Span {
  readonly from: number;
  readonly to: number;
  readonly activity: Activity;
}

/** One session's statement as recorded. */
export interface SessionRun {
  readonly name: SessionName;
  readonly sql: string;
  /** The lock it held or asked for, as the server's lock table showed it while B waited. */
  readonly lock: string;
  /** Whether that lock had been granted at that moment. */
  readonly granted: boolean;
  readonly spans: readonly Span[];
  /** When its statement (A: its COMMIT) returned. */
  readonly end: number;
  /** "ok", or the error: "1205" (MySQL) or "55P03" (PostgreSQL). */
  readonly result: string;
}

const data = (scenario: Scenario) => {
  const values = VERIFIED[scenario];
  if (!values) throw new Error(`no recorded run ${scenario}`);
  return values;
};

const num = (scenario: Scenario, key: string): number => {
  const value = Number(data(scenario)[key]);
  if (!Number.isFinite(value)) throw new Error(`${scenario} has no number ${key}`);
  return value;
};

/** The error code of a recorded result, or "ok". */
export function resultCode(result: string): string {
  if (result.startsWith("ok")) return "ok";
  return /errno=(\d+)/.exec(result)?.[1] ?? /sqlstate=(\w+)/.exec(result)?.[1] ?? "error";
}

/** The lock line for a session, from the observation the run made while B waited. */
function lockOf(scenario: Scenario, name: SessionName): { lock: string; granted: boolean } {
  const values = data(scenario);
  const lines = Object.entries(values)
    .filter(([key]) => /\.(metadata_locks|pg_locks)\.\d+$/.test(key))
    .filter(([key]) =>
      key.startsWith(scenario === "mysql-inplace-end" ? "before_commit" : "at1500"),
    )
    .map(([, value]) => value.split(" "));
  const mine = lines.filter((parts) => parts[0] === name);
  // B holds SHARED_UPGRADABLE and waits for EXCLUSIVE: show the request it waits on.
  const line =
    mine.find((parts) => parts.at(-1) === "PENDING" || parts.at(-1) === "granted=false") ?? mine[0];
  if (!line) return { lock: "", granted: true };
  const lock = line[1] ?? "";
  const status = line.at(-1) ?? "";
  return { lock, granted: status === "GRANTED" || status === "granted=true" };
}

/** Each session of a recorded run, as spans on the run's time axis. */
export function sessionsOf(params: Params): SessionRun[] {
  const { scenario } = params;
  const values = data(scenario);
  const names = params.sessions ?? (["A", "B", "C", "D"] as const);
  const all: SessionRun[] = [];

  // A: holds its lock from its read until its COMMIT returns.
  const aFrom = num(scenario, "A2.start_ms");
  const aEnd = num(scenario, "A3.end_ms");
  all.push({
    name: "A",
    sql: values["A2.sql"] ?? "",
    ...lockOf(scenario, "A"),
    spans: [{ from: aFrom, to: aEnd, activity: "holding" }],
    end: aEnd,
    result: resultCode(values["A3.result"] ?? ""),
  });

  // B: in mysql-inplace-end it builds the index first, then waits at the end.
  const bFrom = num(scenario, "B.start_ms");
  const bEnd = num(scenario, "B.end_ms");
  const waitFrom = scenario === "mysql-inplace-end" ? num(scenario, "B.waiting_seen_ms") : bFrom;
  all.push({
    name: "B",
    sql: values["B.sql"] ?? "",
    ...lockOf(scenario, "B"),
    spans: [
      ...(waitFrom > bFrom ? [{ from: bFrom, to: waitFrom, activity: "running" as const }] : []),
      { from: waitFrom, to: bEnd, activity: "waiting" },
    ],
    end: bEnd,
    result: resultCode(values["B.result"] ?? ""),
  });

  // C and D wait for as long as their statement took, unless it returned at once.
  for (const name of ["C", "D"] as const) {
    if (values[`${name}.start_ms`] === undefined) continue;
    const from = num(scenario, `${name}.start_ms`);
    const end = num(scenario, `${name}.end_ms`);
    const waited = end - from > QUICK_MS;
    all.push({
      name,
      sql: values[`${name}.sql`] ?? "",
      ...(waited ? lockOf(scenario, name) : { lock: "", granted: true }),
      spans: [{ from, to: end, activity: waited ? "waiting" : "running" }],
      end,
      result: resultCode(values[`${name}.result`] ?? ""),
    });
  }
  return all.filter((session) => names.includes(session.name));
}

/** A statement that returned within this many ms did not wait for a lock. */
export const QUICK_MS = 50;

/** When the run's last statement returned. */
export function runEnd(params: Params): number {
  return Math.max(...sessionsOf(params).map((session) => session.end));
}

/** When A sent COMMIT. */
export function commitAt(scenario: Scenario): number {
  return num(scenario, "A3.start_ms");
}

/** What a session is doing at `t`: before it started, on a span, or finished. */
export type SessionState = "idle" | Activity | "done" | "failed";

export function stateAt(session: SessionRun, t: number): SessionState {
  const first = session.spans[0];
  if (!first || t < first.from) return "idle";
  const span = session.spans.find((item) => t >= item.from && t < item.to);
  if (span) return span.activity;
  return session.result === "ok" ? "done" : "failed";
}

/** Sessions waiting for a lock at `t`. */
export function waitingAt(params: Params, t: number): SessionRun[] {
  return sessionsOf(params).filter((session) => stateAt(session, t) === "waiting");
}

/** The most sessions waiting at once over the run (sampled every ms on the recorded edges). */
export function peakWaiting(params: Params): number {
  const sessions = sessionsOf(params);
  const edges = sessions.flatMap((session) => session.spans.map((span) => span.from));
  return Math.max(0, ...edges.map((t) => waitingAt(params, t).length));
}

/**
 * How the run ends:
 * - queued:    the DDL and the queries behind it waited until A committed, then all ran
 * - gave-up:   the DDL hit its lock timeout; the queries behind it ran while A stayed open
 * - end-wait:  the DDL did its work, then waited at the end until A committed
 */
export type Outcome = "queued" | "gave-up" | "end-wait";

export function outcomeOf(scenario: Scenario): Outcome {
  const b = sessionsOf({ scenario }).find((session) => session.name === "B");
  if (b && b.result !== "ok") return "gave-up";
  if (b?.spans.some((span) => span.activity === "running")) return "end-wait";
  return "queued";
}

export const THUMBNAIL_KEY: Params = { scenario: "mysql-queue" };

export const THUMBNAIL_SCENARIO = {
  /** The recorded 3.1 s run played over 5.4 s, then the end stays for 2 s. */
  playMs: 5400,
  holdMs: 2000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: 2.5 s into the run, when B, C and D all wait. */
  get stillAtMs() {
    return Math.round((2500 / runEnd(THUMBNAIL_KEY)) * this.playMs);
  },
};

/** Run time at a point of a loop that plays `runMs` over `playMs` and then holds the end. */
export function runTimeAt(loopMs: number, runMs: number, playMs: number): number {
  return Math.min(runMs, (loopMs / playMs) * runMs);
}
