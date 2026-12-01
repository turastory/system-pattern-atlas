import {
  DEFAULT_PARAMS,
  INSERT_XID,
  simulate,
  THUMBNAIL,
  type Database,
  type Frame,
  type HeapVersion,
  type InnodbRow,
  type ReadResult,
  type SimulationParams,
} from "@/entities/pattern/catalog/mvcc/simulation";
import { measured, VERIFIED } from "@/entities/pattern/catalog/mvcc/verifiedRuns";
import {
  innodbConsistentRead,
  innodbPurgeable,
  pgRemovable,
  pgTupleVisible,
  type PgSnapshot,
  type ReadView,
} from "@/snippets/mvcc/mvcc";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Controls ---------- */

/** No long transaction, one that commits after tick 4, or one still open at the end. */
export type LongChoice = "none" | "commit" | "open";

export const LONG_CHOICES: readonly LongChoice[] = ["none", "commit", "open"];
export const NAPTIMES: readonly number[] = [1, 2, 4];
export const DATABASES: readonly Database[] = ["postgresql", "mysql"];

export interface StageParams {
  readonly db: Database;
  readonly long: LongChoice;
  /** autovacuum_naptime in ticks (PostgreSQL only). */
  readonly naptime: number;
}

export const DEFAULT_STAGE: StageParams = { db: "postgresql", long: "commit", naptime: 2 };

/** The model's parameters for a stage setting; the default setting is the model's DEFAULT_PARAMS. */
export function simParams(stage: StageParams): SimulationParams {
  const commitTick = DEFAULT_PARAMS.longTransaction?.end ?? 4;
  return {
    ...DEFAULT_PARAMS,
    db: stage.db,
    autovacuum_naptime: stage.naptime,
    longTransaction:
      stage.long === "none"
        ? null
        : { begin: 1, end: stage.long === "commit" ? commitTick : DEFAULT_PARAMS.ticks + 1 },
  };
}

/* ---------- What the table holds at one moment ---------- */

/**
 * One PostgreSQL heap slot: a live version, a dead one autovacuum may remove ("dead"), a dead
 * one an open snapshot may still see ("held"), or free space left by an earlier VACUUM.
 */
export type SlotKind = "live" | "dead" | "held" | "free";

export interface SlotView {
  readonly kind: SlotKind;
  readonly version: HeapVersion | null;
  /** L's SELECT of this row would return this version. */
  readonly longReads: boolean;
}

/** One InnoDB row version: the clustered index record, or an undo record purge may discard or must keep. */
export interface UndoView {
  readonly trxId: number;
  readonly value: number;
  readonly kind: "live" | "dead" | "held";
  readonly longReads: boolean;
}

export interface RowView {
  readonly row: number;
  /** Clustered index record first, then the undo records it points to, newest first. */
  readonly chain: readonly UndoView[];
}

/** The last cleanup: autovacuum's counts (PostgreSQL) or purge's (InnoDB). */
export interface Cleanup {
  readonly tick: number;
  readonly removed: number;
  /** VACUUM VERBOSE "dead but not yet removable"; 0 for purge. */
  readonly held: number;
}

export interface StageState {
  /** Update rounds done. */
  readonly tick: number;
  readonly longOpen: boolean;
  readonly slots: readonly SlotView[];
  readonly pages: number;
  readonly dead: number;
  readonly held: number;
  readonly rows: readonly RowView[];
  readonly historyListLength: number;
  readonly cleanup: Cleanup | null;
  readonly longRead: ReadResult | null;
  readonly freshRead: ReadResult;
}

const pagesFor = (slots: number, perPage: number) => Math.max(1, Math.ceil(slots / perPage));

function pgState(
  params: SimulationParams,
  heap: readonly (HeapVersion | null)[],
  tick: number,
  longOpen: boolean,
  cleanup: Cleanup | null,
): StageState {
  const nextXid = INSERT_XID + 1 + tick;
  const committed = (xid: number) => xid < nextXid;
  const begin = params.longTransaction?.begin ?? 0;
  const longXmin = INSERT_XID + begin;
  const horizon = longOpen ? longXmin : nextXid;
  const longSnapshot: PgSnapshot = { xmin: longXmin, xmax: longXmin, xip: [] };
  const freshSnapshot: PgSnapshot = { xmin: nextXid, xmax: nextXid, xip: [] };
  const rowVersions = heap.filter((slot) => slot !== null && slot.row === 0) as HeapVersion[];
  const longVersion = longOpen
    ? rowVersions.find((slot) => pgTupleVisible(slot, longSnapshot, committed))
    : undefined;
  const freshVersion = rowVersions.find((slot) => pgTupleVisible(slot, freshSnapshot, committed));
  const slots = heap.map((version): SlotView => {
    if (version === null) return { kind: "free", version, longReads: false };
    const kind: SlotKind =
      version.xmax === null ? "live" : pgRemovable(version, horizon, committed) ? "dead" : "held";
    return { kind, version, longReads: version === longVersion };
  });
  return {
    tick,
    longOpen,
    slots,
    pages: pagesFor(heap.length, params.tuplesPerPage),
    dead: slots.filter((slot) => slot.kind === "dead" || slot.kind === "held").length,
    held: slots.filter((slot) => slot.kind === "held").length,
    rows: [],
    historyListLength: 0,
    cleanup,
    longRead: longOpen
      ? { value: longVersion?.value ?? null, versionsRead: rowVersions.length }
      : null,
    freshRead: { value: freshVersion?.value ?? null, versionsRead: rowVersions.length },
  };
}

function innodbState(
  params: SimulationParams,
  innodbRows: readonly InnodbRow[],
  tick: number,
  longOpen: boolean,
  cleanup: Cleanup | null,
): StageState {
  const nextXid = INSERT_XID + 1 + tick;
  const longXmin = INSERT_XID + (params.longTransaction?.begin ?? 0);
  const longView: ReadView = { upLimitId: longXmin, lowLimitId: longXmin, ids: [] };
  const freshView: ReadView = { upLimitId: nextXid, lowLimitId: nextXid, ids: [] };
  const views = longOpen ? [longView] : [];
  const rows = innodbRows.map((row): RowView => {
    // L reads row 0 only, as on PostgreSQL.
    const longAt =
      longOpen && row.row === 0 ? innodbConsistentRead(row.chain, longView).versionsRead - 1 : -1;
    return {
      row: row.row,
      chain: row.chain.map((version, index) => {
        const replacedBy = row.chain[index - 1]?.trxId;
        const kind =
          replacedBy === undefined ? "live" : innodbPurgeable(replacedBy, views) ? "dead" : "held";
        return { trxId: version.trxId, value: version.value, kind, longReads: index === longAt };
      }),
    };
  });
  const undoTrx = new Set(
    innodbRows.flatMap((row) => row.chain.slice(0, -1).map((version) => version.trxId)),
  );
  const first = innodbRows[0]?.chain ?? [];
  return {
    tick,
    longOpen,
    slots: [],
    pages: pagesFor(params.rows, params.tuplesPerPage),
    dead: 0,
    held: 0,
    rows,
    historyListLength: undoTrx.size,
    cleanup,
    longRead: longOpen ? innodbConsistentRead(first, longView) : null,
    freshRead: innodbConsistentRead(first, freshView),
  };
}

/* ---------- Events ---------- */

export type EventKind = "begin" | "update" | "commit" | "vacuum" | "purge";
export type LaneName = "L" | "W" | "cleanup";

export const LANES: readonly LaneName[] = ["L", "W", "cleanup"];

/** Where an event sits inside its tick, so badges read left to right in number order. */
const OFFSET: Record<EventKind, number> = {
  begin: -0.32,
  update: 0,
  commit: 0.18,
  vacuum: 0.36,
  purge: 0.36,
};

export interface StageEvent {
  /** Badge number, from 1. */
  readonly n: number;
  readonly tick: number;
  readonly kind: EventKind;
  readonly lane: LaneName;
  /** Position on the time axis in ticks (tick plus the event's offset). */
  readonly at: number;
  /** The table right after this event. */
  readonly state: StageState;
}

export interface StageRun {
  readonly params: SimulationParams;
  readonly frames: readonly Frame[];
  /** The table before the first event. */
  readonly start: StageState;
  readonly events: readonly StageEvent[];
}

/**
 * The model's run broken into events: L's BEGIN before a tick's update, the update, L's COMMIT
 * after it, then autovacuum (PostgreSQL, when it ran) or purge (InnoDB, when it discarded
 * anything). The state between an update and its cleanup replays the model without that tick's
 * cleanup: PostgreSQL vacuums only at the ticks the full run vacuumed before it, and InnoDB
 * puts the tick's new record in front of the previous tick's undo chain.
 */
export function stageRun(params: SimulationParams): StageRun {
  const frames = simulate(params);
  const pg = params.db === "postgresql";
  const vacuumTicks = frames.filter((frame) => frame.vacuum !== null).map((frame) => frame.tick);
  const lt = params.longTransaction;
  const openAt = (tick: number, afterCommit: boolean) =>
    lt !== null && lt.begin <= tick && (tick < lt.end || (tick === lt.end && !afterCommit));

  const stateOf = (frame: Frame, longOpen: boolean, cleanup: Cleanup | null) =>
    pg
      ? pgState(params, frame.heap, frame.tick, longOpen, cleanup)
      : innodbState(params, frame.innodbRows, frame.tick, longOpen, cleanup);

  const beforeCleanup = (tick: number): Frame => {
    const frame = frames[tick] as Frame;
    if (pg) {
      return simulate({
        ...params,
        autovacuum_naptime: Number.POSITIVE_INFINITY,
        vacuumTicks: vacuumTicks.filter((at) => at < tick),
        ticks: tick,
      })[tick] as Frame;
    }
    const previous = frames[tick - 1] as Frame;
    return {
      ...frame,
      innodbRows: frame.innodbRows.map((row, index) => ({
        row: row.row,
        chain: [row.chain[0], ...(previous.innodbRows[index]?.chain ?? [])].filter(
          (version) => version !== undefined,
        ),
      })),
    };
  };

  const events: StageEvent[] = [];
  let cleanup: Cleanup | null = null;
  const push = (tick: number, kind: EventKind, lane: LaneName, state: StageState) =>
    events.push({ n: events.length + 1, tick, kind, lane, at: tick + OFFSET[kind], state });

  const start = stateOf(frames[0] as Frame, false, null);
  for (let tick = 1; tick <= params.ticks; tick += 1) {
    const frame = frames[tick] as Frame;
    const pre = beforeCleanup(tick);
    if (lt?.begin === tick)
      push(tick, "begin", "L", stateOf(frames[tick - 1] as Frame, true, cleanup));
    push(tick, "update", "W", stateOf(pre, openAt(tick, false), cleanup));
    if (lt?.end === tick) push(tick, "commit", "L", stateOf(pre, false, cleanup));
    if (pg && frame.vacuum) {
      cleanup = { tick, removed: frame.vacuum.removed, held: frame.vacuum.deadNotRemovable };
      push(tick, "vacuum", "cleanup", stateOf(frame, openAt(tick, true), cleanup));
    }
    if (!pg && frame.purged > 0) {
      cleanup = { tick, removed: frame.purged, held: 0 };
      push(tick, "purge", "cleanup", stateOf(frame, openAt(tick, true), cleanup));
    }
  }
  return { params, frames, start, events };
}

/** The state after `cursor` events (0 = before the first). */
export function stateAt(run: StageRun, cursor: number): StageState {
  if (cursor <= 0) return run.start;
  return (run.events[Math.min(cursor, run.events.length) - 1] as StageEvent).state;
}

/** L's snapshot on the time axis: from its BEGIN to its COMMIT, or to now while it is open. */
export function snapshotSpan(run: StageRun, cursor: number): { from: number; to: number } | null {
  const begin = run.events.find((event) => event.kind === "begin");
  if (!begin || begin.n > cursor) return null;
  const commit = run.events.find((event) => event.kind === "commit");
  if (commit && commit.n <= cursor) return { from: begin.at, to: commit.at };
  const now = run.events[Math.min(cursor, run.events.length) - 1]?.at ?? begin.at;
  return { from: begin.at, to: Math.max(begin.at, now) };
}

/** Amber when cleanup ran and an open snapshot kept dead versions, ink when it removed some. */
export function cleanupHeld(cleanup: Cleanup | null): boolean {
  return cleanup !== null && cleanup.held > 0 && cleanup.removed === 0;
}

/* ---------- Thumbnail ---------- */

/** The card loop: the thumbnail scenario, one event every 750 ms, then 2.6 s on the end. */
export const THUMB = {
  run: stageRun(THUMBNAIL),
  eventMs: 750,
  holdMs: 2600,
} as const;

export const THUMB_PERIOD_MS = THUMB.run.events.length * THUMB.eventMs + THUMB.holdMs;

export function thumbCursor(timeMs: number): number {
  const time = ((timeMs % THUMB_PERIOD_MS) + THUMB_PERIOD_MS) % THUMB_PERIOD_MS;
  return Math.min(THUMB.run.events.length, Math.floor(time / THUMB.eventMs));
}

/* ---------- Recorded runs ---------- */

/** One recorded measurement on the observed strip, in the order the run took them. */
export interface ObservedBar {
  readonly key: string;
  readonly value: number;
  /** A VACUUM VERBOSE count recorded at this point. */
  readonly vacuum?: { readonly removed: number; readonly held: number };
}

const num = (text: string, pattern: RegExp) => Number(pattern.exec(text)?.[1] ?? Number.NaN);

function vacuumCounts(report: string) {
  return {
    removed: num(report, /tuples: (\d+) removed/),
    held: num(report, /(\d+) are dead but not yet removable/),
  };
}

/** The recorded run's version string, e.g. "PostgreSQL 17.12". */
export function engineName(db: Database): string {
  const version = VERIFIED.versions[db].image.split(":")[1] ?? "";
  return `${db === "postgresql" ? "PostgreSQL" : "MySQL"} ${version}`;
}

/**
 * The recorded bars for a database:
 * - PostgreSQL (bloat): table pages at the start, after four full updates with a snapshot open,
 *   after COMMIT and VACUUM, after four more updates, after VACUUM FULL, and the control run.
 * - InnoDB (hot-row, then history): History list length before, while the snapshot was open,
 *   1 s and 10 s after COMMIT; the second run's values while open and 10 s after COMMIT.
 */
export function observedBars(db: Database): ObservedBar[] {
  if (db === "postgresql") {
    const pages = (key: string) => Number(measured("postgresql", "bloat", key));
    return [
      { key: "start", value: pages("pages-start") },
      {
        key: "held",
        value: pages("pages-updated"),
        vacuum: vacuumCounts(measured("postgresql", "bloat", "vacuum-held")),
      },
      {
        key: "after",
        value: pages("pages-after-vacuum"),
        vacuum: vacuumCounts(measured("postgresql", "bloat", "vacuum-after")),
      },
      { key: "reused", value: pages("pages-reused") },
      { key: "full", value: pages("pages-vacuum-full") },
      { key: "control", value: pages("control-pages") },
    ];
  }
  const samples = (scenario: string) =>
    measured("mysql", scenario, "hll-after").split(",").map(Number);
  const hot = samples("hot-row");
  const history = samples("history");
  return [
    { key: "start", value: Number(measured("mysql", "hot-row", "hll-start")) },
    { key: "held", value: Number(measured("mysql", "hot-row", "hll-held")) },
    { key: "after1", value: hot[1] ?? Number.NaN },
    { key: "after10", value: hot.at(-1) ?? Number.NaN },
    { key: "otherHeld", value: Number(measured("mysql", "history", "hll-held")) },
    { key: "otherAfter10", value: history.at(-1) ?? Number.NaN },
  ];
}

/** How many update transactions a recorded run made, from its statement. */
export function updateTransactions(scenario: "hot-row" | "history"): number {
  const key = scenario === "hot-row" ? "updates" : "update-all-x4";
  const step = VERIFIED.runs
    .find((run) => run.db === "mysql" && run.scenario === scenario)
    ?.steps.find((item) => item.key === key);
  return num(step?.statement ?? "", /\((\d+) transactions\)/);
}

/** The InnoDB table file size (bytes) at the start and while the snapshot was open. */
export function innodbTableBytes(): { readonly start: number; readonly held: number } {
  const size = (key: string) => num(measured("mysql", "history", key), /atlas\/t=(\d+)/);
  return { start: size("sizes-start"), held: size("sizes-held") };
}
