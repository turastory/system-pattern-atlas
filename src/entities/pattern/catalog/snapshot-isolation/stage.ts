import {
  sessionState,
  sessionsOf,
  stepView,
  type RecordedRun,
  type RecordedStep,
  type StepView,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  readViewOf,
  snapshotStep,
  versionsAt,
  type Database,
  type Level,
  type ReadView,
  type VersionStatus,
} from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Steps ---------- */

/**
 * How a step looks after `cursor` steps. A step of a session that is still blocked on an
 * earlier statement has not been sent yet, so it stays pending until that wait ends.
 */
export function shownView(run: RecordedRun, index: number, cursor: number): StepView {
  const step = run.steps[index];
  if (!step) return { kind: "pending" };
  const blocked = run.steps.some(
    (earlier, at) =>
      at < index &&
      earlier.session === step.session &&
      stepView(earlier, at, cursor).kind === "waiting",
  );
  return blocked ? { kind: "pending" } : stepView(step, index, cursor);
}

/** The verb of a step, as the label over its badge shows it. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return "SELECT";
    case "write":
      return "UPDATE";
    case "rollback":
      return "ROLLBACK";
    default:
      return "COMMIT";
  }
}

/** The recorded SQL as sent; MySQL's two-statement begin shows its isolation part only. */
export function shortStatement(step: RecordedStep): string {
  if (step.action !== "begin") return step.statement;
  const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
  return step.statement.startsWith("BEGIN")
    ? `BEGIN ISOLATION LEVEL ${level}`
    : `SET TRANSACTION ISOLATION LEVEL ${level}`;
}

/** Badge tone: ink once it ran, amber while it waits or when it was rejected, grey otherwise. */
export function stepTone(view: StepView): Tone {
  switch (view.kind) {
    case "pending":
    case "skipped":
      return "idle";
    case "waiting":
    case "failed":
      return "block";
    case "done":
      return "on";
  }
}

/** The short result under a badge, or null. */
export type StepNote =
  | { readonly kind: "read"; readonly value: string }
  | { readonly kind: "set"; readonly value: number }
  | { readonly kind: "add" }
  | { readonly kind: "wait" }
  | { readonly kind: "error"; readonly code: string }
  | { readonly kind: "skip" };

export function stepNote(step: RecordedStep, view: StepView): StepNote | null {
  switch (view.kind) {
    case "waiting":
      return { kind: "wait" };
    case "failed":
      return { kind: "error", code: step.errorCode || step.sqlstate };
    case "skipped":
      return { kind: "skip" };
    case "pending":
      return null;
    case "done": {
      if (step.action === "read") return { kind: "read", value: step.value };
      if (step.action !== "write") return null;
      const literal = /SET (?:v|balance) = (-?\d+)/.exec(step.statement);
      return literal ? { kind: "set", value: Number(literal[1]) } : { kind: "add" };
    }
  }
}

/** A lock wait on a lane: from the step that waited to where it is now (or ended). */
export interface WaitSpan {
  readonly session: string;
  readonly from: number;
  /** Step position the wait reaches, fractional while it is still waiting. */
  readonly to: number;
  readonly open: boolean;
}

/** Waits after `cursor` steps plus `progress` (0 to 1) of the next one, in step positions. */
export function waitSpans(run: RecordedRun, cursor: number, progress = 0): WaitSpan[] {
  const spans: WaitSpan[] = [];
  const covered = new Map<string, number>();
  run.steps.forEach((step, index) => {
    const issued = index + 1;
    const finished = step.finishedAtStep;
    if (finished === null || finished === issued || issued > cursor) return;
    // A later step of the same session queued behind the wait only inherits its end.
    if (issued < (covered.get(step.session) ?? 0)) return;
    covered.set(step.session, finished);
    const open = finished > cursor;
    spans.push({
      session: step.session,
      from: issued,
      to: open ? Math.min(finished, cursor + progress) : finished,
      open,
    });
  });
  return spans;
}

/** Steps that reach the table at `cursor`: the one just issued, a wait that just ended, every open wait. */
export interface Hop {
  readonly index: number;
  readonly session: string;
  /** Reads come back from the table; writes and commits go to it. */
  readonly direction: "from-store" | "to-store";
  readonly rows: readonly string[];
  readonly waiting: boolean;
  readonly failed: boolean;
}

export function activeHops(run: RecordedRun, cursor: number): Hop[] {
  const hops: Hop[] = [];
  run.steps.forEach((step, index) => {
    if (step.action === "begin") return;
    const view = shownView(run, index, cursor);
    const issuedNow = index + 1 === cursor;
    const releasedNow =
      (view.kind === "done" || view.kind === "failed") &&
      view.waited &&
      view.finishedAtStep === cursor;
    if (view.kind === "skipped" || view.kind === "pending") return;
    if (!issuedNow && !releasedNow && view.kind !== "waiting") return;
    hops.push({
      index,
      session: step.session,
      direction: step.action === "read" ? "from-store" : "to-store",
      rows: rowsTouched(run, step),
      waiting: view.kind === "waiting",
      failed: view.kind === "failed",
    });
  });
  return hops;
}

/** Whether a session waits for a lock or was rolled back by the database at `cursor`. */
export function sessionBlocked(run: RecordedRun, session: string, cursor: number): boolean {
  const state = sessionState(run, session, cursor);
  return state === "waiting" || state === "aborted";
}

/**
 * Where a session reads from its snapshot, in step positions: from the step that took it to the
 * step that ended the transaction, or to `cursor` while it is open. Null without a snapshot.
 */
export function snapshotBand(
  run: RecordedRun,
  session: string,
  cursor: number,
  view: ReadView,
): { readonly from: number; readonly to: number } | null {
  if (view !== "transaction") return null;
  const from = snapshotStep(run, session, cursor);
  if (from === null) return null;
  let to = Math.max(from, cursor);
  run.steps.forEach((step, index) => {
    if (step.session !== session) return;
    const shown = shownView(run, index, cursor);
    const ends =
      shown.kind === "failed" ||
      (shown.kind === "done" && (step.action === "commit" || step.action === "rollback"));
    if (ends && shown.finishedAtStep < to) to = Math.max(from, shown.finishedAtStep);
  });
  return { from, to };
}

/* ---------- The table: row versions and who reads which ---------- */

/** The rows each scenario starts with (research/verify/snapshot-isolation/run.mjs). */
export function initialRows(run: RecordedRun): Readonly<Record<string, number>> {
  return run.scenario === "read-only-anomaly" ? { x: 0, y: 0 } : { x: 10 };
}

export function tableOf(run: RecordedRun): { readonly name: string; readonly column: string } {
  return run.scenario === "read-only-anomaly"
    ? { name: "accounts", column: "balance" }
    : { name: "kv", column: "v" };
}

/** The rows a statement names in its WHERE clause, or every row. */
export function rowsTouched(run: RecordedRun, step: RecordedStep): readonly string[] {
  const row = /WHERE (?:k|id) = '(\w+)'/.exec(step.statement)?.[1];
  if (row) return [row];
  return step.action === "begin" ? [] : Object.keys(initialRows(run));
}

/** The step at which a session's COMMIT finished, or null if it never commits. */
export function commitStepOf(run: RecordedRun, session: string): number | null {
  const index = run.steps.findIndex(
    (step) => step.session === session && step.action === "commit" && step.result.startsWith("ok"),
  );
  if (index < 0) return null;
  return run.steps[index]?.finishedAtStep ?? index + 1;
}

export type VersionMark = "locked" | "conflict" | "lost";

/** One version of a row: the initial value, or one a write created. */
export interface ChainVersion {
  readonly row: string;
  readonly value: number;
  /** The writer; null for the row as the scenario set it up. */
  readonly session: string | null;
  /** The step that wrote it; 0 for the initial value. */
  readonly step: number;
  readonly status: VersionStatus;
  /** Step at which it became visible to others; 0 for the initial value. */
  readonly committedAt: number | null;
  readonly mark: VersionMark | null;
}

/** A transaction whose reads would return `version` of a row right now. */
export interface Reader {
  readonly session: string;
  readonly row: string;
  /** Index into that row's versions. */
  readonly version: number;
  /** The database rolled this transaction back; its tag stays on the snapshot it read from. */
  readonly aborted: boolean;
}

export interface StoreView {
  readonly rows: readonly { readonly name: string; readonly versions: readonly ChainVersion[] }[];
  readonly readers: readonly Reader[];
  readonly readView: ReadView;
}

/**
 * The versions of each row after `cursor` steps. `v = v + 1` adds 1 to the version its writer
 * builds on: its own earlier version, or else the newest committed one when the write finished.
 */
function chains(run: RecordedRun, cursor: number): Map<string, ChainVersion[]> {
  const result = new Map<string, ChainVersion[]>();
  for (const [row, value] of Object.entries(initialRows(run)))
    result.set(row, [
      { row, value, session: null, step: 0, status: "committed", committedAt: 0, mark: null },
    ]);
  const written = versionsAt(run, cursor)
    .map((version) => ({
      ...version,
      finished: run.steps[version.step - 1]?.finishedAtStep ?? version.step,
    }))
    .toSorted((left, right) => left.finished - right.finished || left.step - right.step);
  for (const version of written) {
    const chain = result.get(version.row) ?? [];
    const committedAt = commitStepOf(run, version.session);
    let value = version.value;
    if (value === null) {
      const own = chain.findLast((item) => item.session === version.session);
      const base =
        own ??
        chain.findLast((item) => item.committedAt !== null && item.committedAt <= version.finished);
      value = (base?.value ?? 0) + 1;
    }
    chain.push({
      row: version.row,
      value,
      session: version.session,
      step: version.step,
      status: version.status,
      committedAt: version.status === "committed" ? committedAt : null,
      mark: null,
    });
    result.set(version.row, chain);
  }
  return result;
}

/** Whether a session has a read view yet: a snapshot, or any statement sent at statement level. */
function reading(run: RecordedRun, session: string, cursor: number, view: ReadView): boolean {
  if (view === "transaction") return snapshotStep(run, session, cursor) !== null;
  return run.steps.some(
    (step, index) =>
      step.session === session &&
      step.action !== "begin" &&
      shownView(run, index, cursor).kind !== "pending",
  );
}

/**
 * The version a plain SELECT by `session` returns: its own uncommitted write, else the newest
 * version committed before its snapshot (REPEATABLE READ, PostgreSQL SERIALIZABLE), else the
 * newest committed version (READ COMMITTED, InnoDB SERIALIZABLE).
 */
function visibleIndex(
  chain: readonly ChainVersion[],
  session: string,
  snapshot: number | null,
  cursor: number,
): number {
  const own = chain.findLastIndex(
    (version) => version.session === session && version.status === "uncommitted",
  );
  if (own >= 0) return own;
  let best = -1;
  let bestAt = -1;
  chain.forEach((version, index) => {
    const at = version.committedAt;
    if (at === null) return;
    const visible = snapshot === null ? at <= cursor : at < snapshot;
    if (visible && at >= bestAt) {
      best = index;
      bestAt = at;
    }
  });
  return best;
}

export function storeAt(run: RecordedRun, cursor: number): StoreView {
  const view = readViewOf(run.db as Database, run.isolation as Level);
  const versions = chains(run, cursor);
  const marks = new Map<ChainVersion, VersionMark>();

  run.steps.forEach((step, index) => {
    const shown = shownView(run, index, cursor);
    for (const row of rowsTouched(run, step)) {
      const chain = versions.get(row) ?? [];
      if (shown.kind === "waiting")
        for (const version of chain)
          if (version.status === "uncommitted" && version.session !== step.session)
            marks.set(version, "locked");
      // PostgreSQL's write conflict: another transaction committed this row after the snapshot.
      if (shown.kind === "failed" && step.message.includes("concurrent update")) {
        const snapshot = snapshotStep(run, step.session, cursor) ?? 0;
        for (const version of chain)
          if (
            version.session !== step.session &&
            version.committedAt !== null &&
            version.committedAt >= snapshot
          )
            marks.set(version, "conflict");
      }
    }
  });
  if (cursor >= run.steps.length && run.final.anomaly && lostUpdate(run))
    for (const chain of versions.values()) {
      const last = chain.at(-1);
      if (last) marks.set(last, "lost");
    }

  const rows = [...versions.entries()].map(([name, chain]) => ({
    name,
    versions: chain.map((version) => ({ ...version, mark: marks.get(version) ?? null })),
  }));
  const readers: Reader[] = [];
  for (const session of sessionsOf(run)) {
    const state = sessionState(run, session, cursor);
    const aborted = state === "aborted" && view === "transaction";
    if (state !== "active" && state !== "waiting" && !aborted) continue;
    if (!reading(run, session, cursor, view)) continue;
    const snapshot = view === "transaction" ? snapshotStep(run, session, cursor) : null;
    for (const { name, versions: chain } of rows) {
      const version = visibleIndex(chain, session, snapshot, cursor);
      if (version >= 0) readers.push({ session, row: name, version, aborted });
    }
  }
  return { rows, readers, readView: view };
}

/** What `session`'s plain SELECT would return now, in the recorded value format. */
export function visibleValue(
  run: RecordedRun,
  session: string,
  cursor: number,
  rows: readonly string[],
): string {
  const view = readViewOf(run.db as Database, run.isolation as Level);
  const snapshot = view === "transaction" ? snapshotStep(run, session, cursor) : null;
  const versions = chains(run, cursor);
  const values = rows.map((row) => {
    const chain = versions.get(row) ?? [];
    return { row, value: chain[visibleIndex(chain, session, snapshot, cursor)]?.value };
  });
  return values.length === 1
    ? String(values[0]?.value)
    : values.map(({ row, value }) => `${row}=${value}`).join(",");
}

function lostUpdate(run: RecordedRun): boolean {
  return run.scenario !== "snapshot-start" && run.scenario !== "read-only-anomaly";
}

/* ---------- Outcome ---------- */

/**
 * What the run shows so far, for the value under the table:
 * - running: nothing decided yet; waiting: a transaction waits for a row lock
 * - first-updater: PostgreSQL rolled the later writer back (40001, concurrent update)
 * - serialization: PostgreSQL SERIALIZABLE rolled a transaction back (40001, read/write dependencies)
 * - deadlock: InnoDB rolled a transaction back (1213)
 * - lost / non-repeatable / read-only: every step ran and the scenario's anomaly happened
 * - repeatable / both / rolled-back: every step ran without it
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly session: string }
  | {
      readonly kind: "first-updater";
      readonly session: string;
      readonly code: string;
      readonly afterWait: boolean;
    }
  | { readonly kind: "serialization"; readonly session: string; readonly code: string }
  | { readonly kind: "deadlock"; readonly session: string; readonly code: string }
  | { readonly kind: "lost"; readonly state: string }
  | { readonly kind: "non-repeatable"; readonly reads: readonly string[] }
  | { readonly kind: "read-only"; readonly printed: string; readonly state: string }
  | { readonly kind: "repeatable"; readonly reads: readonly string[] }
  | { readonly kind: "both"; readonly state: string }
  | { readonly kind: "rolled-back"; readonly state: string };

export type OutcomeKind = LiveOutcome["kind"];

function readsOf(run: RecordedRun, session: string): string[] {
  return run.steps
    .filter((step) => step.session === session && step.action === "read" && step.result === "ok")
    .map((step) => step.value);
}

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const views = run.steps.map((step, index) => ({ step, view: shownView(run, index, cursor) }));
  const failed = views.find(({ view }) => view.kind === "failed");
  if (failed && failed.view.kind === "failed") {
    const { step } = failed;
    if (step.errorCode === "1213")
      return { kind: "deadlock", session: step.session, code: step.errorCode };
    if (step.message.includes("concurrent update"))
      return {
        kind: "first-updater",
        session: step.session,
        code: step.sqlstate,
        afterWait: failed.view.waited,
      };
    return { kind: "serialization", session: step.session, code: step.sqlstate };
  }
  const waiting = views.find(({ view }) => view.kind === "waiting");
  if (waiting) return { kind: "waiting", session: waiting.step.session };
  if (cursor < run.steps.length) return { kind: "running" };
  const state = run.final.state;
  switch (run.scenario) {
    case "snapshot-start": {
      const reads = readsOf(run, "T1");
      return run.final.anomaly ? { kind: "non-repeatable", reads } : { kind: "repeatable", reads };
    }
    case "read-only-anomaly":
      return { kind: "read-only", printed: readsOf(run, "T3")[0] ?? "", state };
    default:
      if (run.final.anomaly) return { kind: "lost", state };
      return run.steps.some((step) => step.action === "rollback")
        ? { kind: "rolled-back", state }
        : { kind: "both", state };
  }
}

/** Red for an anomaly, amber for a rejection or a lock wait, ink for a run that kept the rules. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "lost":
    case "non-repeatable":
    case "read-only":
      return "fail";
    case "running":
      return "idle";
    case "repeatable":
    case "both":
    case "rolled-back":
      return "on";
    default:
      return "block";
  }
}

/** How a whole run ends, for the dots on the option buttons. */
export function endOf(run: RecordedRun): LiveOutcome {
  return liveOutcome(run, run.steps.length);
}

/**
 * The step whose note turns red once the anomaly is final: the write that overwrote the other
 * (lost update), T1's second read (non-repeatable read) or T3's report (read-only anomaly).
 */
export function anomalyStep(run: RecordedRun): number | null {
  if (!run.final.anomaly) return null;
  const last = (match: (step: RecordedStep) => boolean) => {
    const index = run.steps.findLastIndex(match);
    return index < 0 ? null : index;
  };
  switch (run.scenario) {
    case "snapshot-start":
      return last((step) => step.session === "T1" && step.action === "read");
    case "read-only-anomaly":
      return last((step) => step.session === "T3" && step.action === "read");
    default:
      return last((step) => step.session === "T2" && step.action === "write");
  }
}
