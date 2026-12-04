/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: Alice and Bob are on call. PostgreSQL SERIALIZABLE (SSI).
 * - Event: T1 and T2 each read two on call and each takes one doctor off; T1 commits.
 * - Notice: T2's COMMIT fails with 40001 (read/write dependencies), so one doctor stays on call.
 *   No lock wait happens anywhere in the run.
 */

import {
  findRun,
  sessionState,
  stepView,
  type RecordedRun,
  type VerifiedData,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import { VERIFIED } from "@/entities/pattern/catalog/serializable-snapshot-isolation/verifiedRuns";

/**
 * SSI simulation: transactions replay a history recorded on postgres:17.12
 * (research/verify/serializable-snapshot-isolation/results.tsv). Every step result is a recorded
 * run; the model only replays it and adds the rows the stage draws.
 */

export const LEVELS = ["REPEATABLE READ", "SERIALIZABLE"] as const;
export type Level = (typeof LEVELS)[number];

export const SCENARIOS = [
  /** On-call doctors: both read two on call, each takes one off. */
  "write-skew",
  /** The same, then T2 runs again from the start as T2'. */
  "write-skew-retry",
  /** Fekete, O'Neil and O'Neil 2004, Example 1.3: T3 only reads. */
  "read-only-anomaly",
  /** The same history with T3 as READ ONLY DEFERRABLE. */
  "read-only-deferrable",
  /** Two shifts with nothing in common, read with a sequential scan. */
  "disjoint-seqscan",
  /** The same through an index on shift_id; updates move rows to other pages. */
  "disjoint-index",
  /** The same through the index, fillfactor 50 so that updates stay on their page (HOT). */
  "disjoint-index-hot",
] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** Controls: the level is what BEGIN ISOLATION LEVEL names (PostgreSQL only). */
export interface SimulationParams {
  readonly transactionIsolation: Level;
  readonly scenario: Scenario;
}

export function runFor(params: SimulationParams, data: VerifiedData = VERIFIED): RecordedRun {
  return findRun(data, {
    db: "postgresql",
    scenario: params.scenario,
    isolation: params.transactionIsolation,
  });
}

/** Rows each scenario shows, with their starting value. */
export function startRows(scenario: string): readonly { id: string; value: string }[] {
  if (scenario.startsWith("read-only"))
    return [
      { id: "x", value: "0" },
      { id: "y", value: "0" },
    ];
  const names = scenario.startsWith("disjoint")
    ? ["Alice", "Bob", "Carol", "Dave"]
    : ["Alice", "Bob"];
  return names.map((id) => ({ id, value: "on" }));
}

/** The row a write changes and the value it leaves: `Alice` off, or `y` = 20. */
export function writeOf(statement: string): { id: string; value: string } | null {
  const doctor = /SET on_call = false WHERE name = '(\w+)'/.exec(statement);
  if (doctor?.[1]) return { id: doctor[1], value: "off" };
  const balance = /SET balance = (-?\d+) WHERE id = '(\w+)'/.exec(statement);
  if (balance?.[1] && balance[2]) return { id: balance[2], value: balance[1] };
  return null;
}

export interface RowView {
  readonly id: string;
  /** Value as committed after `cursor` steps. */
  readonly committed: string;
  /** Value written by a transaction that has not committed yet, and who wrote it. */
  readonly pending: { readonly value: string; readonly session: string } | null;
}

/** Committed values plus uncommitted writes after `cursor` steps. A rolled-back write vanishes. */
export function rowsAt(run: RecordedRun, cursor: number): readonly RowView[] {
  const rows = startRows(run.scenario).map((row) => ({
    id: row.id,
    committed: row.value,
    pending: null as RowView["pending"],
  }));
  run.steps.forEach((step, index) => {
    if (step.action !== "write" || stepView(step, index, cursor).kind !== "done") return;
    const write = writeOf(step.statement);
    const row = rows.find((item) => item.id === write?.id);
    if (!write || !row) return;
    const state = sessionState(run, step.session, cursor);
    if (state === "committed") row.committed = write.value;
    else if (state !== "aborted" && state !== "rolled-back")
      row.pending = { value: write.value, session: step.session };
  });
  return rows;
}

/** Doctors still on call in the shift the on-call scenarios check, after `cursor` steps. */
export function onCallAt(run: RecordedRun, cursor: number): number {
  return rowsAt(run, cursor).filter(
    (row) => (row.id === "Alice" || row.id === "Bob") && row.committed === "on",
  ).length;
}

/** What the read-only transaction T3 printed, once its read returned. */
export function reportOf(run: RecordedRun, cursor: number): string | null {
  const index = run.steps.findIndex((step) => step.session === "T3" && step.action === "read");
  const step = run.steps[index];
  if (!step || stepView(step, index, cursor).kind !== "done") return null;
  return step.value;
}

export const THUMBNAIL = {
  params: {
    transactionIsolation: "SERIALIZABLE",
    scenario: "write-skew",
  } satisfies SimulationParams,
  /** One step every 900 ms, then the result stays for 2.8 s. */
  stepMs: 900,
  holdMs: 2800,
  stepCount: 8,
  get periodMs() {
    return this.stepMs * this.stepCount + this.holdMs;
  },
  /** Reduced motion: the end, with T2 rolled back and one doctor on call. */
  get stillAtMs() {
    return this.stepMs * this.stepCount + 100;
  },
} as const;

/** Steps issued at `timeMs` in the thumbnail loop (0..stepCount). */
export function thumbnailCursor(timeMs: number): number {
  const time = ((timeMs % THUMBNAIL.periodMs) + THUMBNAIL.periodMs) % THUMBNAIL.periodMs;
  return Math.min(THUMBNAIL.stepCount, Math.floor(time / THUMBNAIL.stepMs));
}
