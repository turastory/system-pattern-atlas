/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: pages A and B on disk hold 0. T1 sets both to 1; its records go to the WAL.
 * - Event: COMMIT flushes the WAL only; the pages stay in memory. Then the server crashes.
 * - Notice: the disk still has A = 0, B = 0, and recovery replays the WAL so both become 1.
 */

import {
  append,
  committed,
  durable,
  emptyLog,
  flush,
  redo,
  type Log,
  type Lsn,
  type Pages,
} from "@/snippets/write-ahead-log/writeAheadLog";

/**
 * A database with a few pages, a buffer cache in memory, a data file on disk and a log, run
 * through a fixed list of actions. The log rules come from the TypeScript example
 * (src/snippets/write-ahead-log/writeAheadLog.ts).
 *
 * - `in-place`: no log. COMMIT writes each changed page to the data file, one at a time.
 * - `wal`: COMMIT flushes the log; pages stay dirty in memory until a checkpoint writes them.
 * - `checkpoint`: as `wal`, with a CHECKPOINT between transactions that moves the redo point.
 * - `async`: synchronous_commit = off. COMMIT returns before its record is flushed; the WAL
 *   writer's periodic flush (every wal_writer_delay) is the `walwriter` action.
 *
 * Every scenario ends with a crash (memory is lost, the data file and the flushed log stay) and
 * recovery. Model limits: one value per page, one record per change, no torn pages. Real runs on
 * postgres:17.12 are in verifiedRuns.ts.
 */

export type Scenario = "in-place" | "wal" | "checkpoint" | "async";

export interface SimulationParams {
  readonly scenario: Scenario;
}

export const DEFAULT_PARAMS: SimulationParams = { scenario: "wal" };
export const THUMBNAIL: SimulationParams = DEFAULT_PARAMS;

export const PAGES = ["A", "B", "C"] as const;
export type PageName = (typeof PAGES)[number];

export type Action =
  | {
      readonly kind: "update";
      readonly tx: string;
      readonly page: PageName;
      readonly value: number;
    }
  | { readonly kind: "commit"; readonly tx: string }
  | { readonly kind: "write-page"; readonly page: PageName }
  | { readonly kind: "walwriter" }
  | { readonly kind: "checkpoint" }
  | { readonly kind: "crash" }
  | { readonly kind: "recover" };

export function script(scenario: Scenario): readonly Action[] {
  switch (scenario) {
    case "in-place":
      return [
        { kind: "update", tx: "T1", page: "A", value: 1 },
        { kind: "update", tx: "T1", page: "B", value: 1 },
        { kind: "commit", tx: "T1" },
        { kind: "write-page", page: "A" },
        { kind: "crash" },
        { kind: "recover" },
      ];
    case "wal":
      return [
        { kind: "update", tx: "T1", page: "A", value: 1 },
        { kind: "update", tx: "T1", page: "B", value: 1 },
        { kind: "commit", tx: "T1" },
        { kind: "crash" },
        { kind: "recover" },
      ];
    case "checkpoint":
      return [
        { kind: "update", tx: "T1", page: "A", value: 1 },
        { kind: "commit", tx: "T1" },
        { kind: "update", tx: "T2", page: "B", value: 2 },
        { kind: "commit", tx: "T2" },
        { kind: "checkpoint" },
        { kind: "update", tx: "T3", page: "C", value: 3 },
        { kind: "commit", tx: "T3" },
        { kind: "crash" },
        { kind: "recover" },
      ];
    case "async":
      return [
        { kind: "update", tx: "T1", page: "A", value: 1 },
        { kind: "commit", tx: "T1" },
        { kind: "walwriter" },
        { kind: "update", tx: "T2", page: "B", value: 2 },
        { kind: "commit", tx: "T2" },
        { kind: "update", tx: "T3", page: "C", value: 3 },
        { kind: "commit", tx: "T3" },
        { kind: "crash" },
        { kind: "recover" },
      ];
  }
}

export interface MemoryPage {
  readonly value: number;
  readonly lsn: Lsn;
  readonly dirty: boolean;
}

export interface Frame {
  readonly tick: number;
  readonly action: Action | null;
  /** Buffer cache; empty after the crash until recovery. */
  readonly memory: Readonly<Partial<Record<PageName, MemoryPage>>>;
  readonly disk: Pages;
  readonly log: Log;
  /** Redo point of the last checkpoint. */
  readonly redoFrom: Lsn;
  /** Transactions the client was told are committed. */
  readonly acknowledged: readonly string[];
  readonly crashed: boolean;
  /** Records applied by recovery (set on the recover frame). */
  readonly replayed: number | null;
}

export type Outcome = "half-applied" | "recovered" | "lost";

export interface Result {
  readonly frames: readonly Frame[];
  readonly outcome: Outcome;
  /** Acknowledged transactions whose changes are gone after recovery. */
  readonly lost: readonly string[];
  /** Durable update records recovery could have read, and how many it applied. */
  readonly durableUpdates: number;
  readonly replayed: number;
}

const ZERO: Pages = Object.fromEntries(PAGES.map((page) => [page, { value: 0, lsn: 0 }]));

export function simulate(params: SimulationParams = DEFAULT_PARAMS): Result {
  const actions = script(params.scenario);
  const useLog = params.scenario !== "in-place";
  const synchronous = params.scenario !== "async";
  let memory: Partial<Record<PageName, MemoryPage>> = Object.fromEntries(
    PAGES.map((page) => [page, { value: 0, lsn: 0, dirty: false }]),
  );
  let disk: Pages = ZERO;
  let log: Log = emptyLog;
  let redoFrom: Lsn = 0;
  let crashed = false;
  let replayed: number | null = null;
  const acknowledged: string[] = [];
  const writes = new Map<string, PageName[]>();
  const frames: Frame[] = [];

  const record = (tick: number, action: Action | null) =>
    frames.push({
      tick,
      action,
      memory: { ...memory },
      disk,
      log,
      redoFrom,
      acknowledged: [...acknowledged],
      crashed,
      replayed,
    });

  const writePage = (page: PageName) => {
    const current = memory[page];
    if (!current) return;
    disk = { ...disk, [page]: { value: current.value, lsn: current.lsn } };
    memory = { ...memory, [page]: { ...current, dirty: false } };
  };

  record(0, null);
  actions.forEach((action, index) => {
    const tick = index + 1;
    switch (action.kind) {
      case "update": {
        let lsn = 0;
        if (useLog) ({ log, lsn } = append(log, action));
        memory = { ...memory, [action.page]: { value: action.value, lsn, dirty: true } };
        writes.set(action.tx, [...(writes.get(action.tx) ?? []), action.page]);
        break;
      }
      case "commit":
        if (useLog) {
          ({ log } = append(log, { kind: "commit", tx: action.tx }));
          if (synchronous) log = flush(log);
        }
        // In-place mode acknowledges only after its pages are written (next actions).
        if (useLog) acknowledged.push(action.tx);
        break;
      case "write-page":
        writePage(action.page);
        break;
      case "walwriter":
        log = flush(log);
        break;
      case "checkpoint": {
        log = flush(log);
        redoFrom = (log.records.at(-1)?.lsn ?? 0) + 1;
        for (const page of PAGES) if (memory[page]?.dirty) writePage(page);
        break;
      }
      case "crash":
        memory = {};
        log = durable(log);
        crashed = true;
        break;
      case "recover": {
        const result = useLog ? redo(disk, log, redoFrom) : { pages: disk, applied: 0 };
        disk = result.pages;
        replayed = result.applied;
        memory = Object.fromEntries(
          PAGES.map((page) => [page, { ...(disk[page] ?? { value: 0, lsn: 0 }), dirty: false }]),
        );
        crashed = false;
        break;
      }
    }
    record(tick, action);
  });

  const survivors = new Set(useLog ? committed(log) : []);
  const lost = acknowledged.filter((tx) => !survivors.has(tx));
  const halfApplied = [...writes.values()].some((pages) => {
    const changed = pages.filter((page) => (disk[page]?.value ?? 0) !== 0).length;
    return changed > 0 && changed < pages.length;
  });
  return {
    frames,
    outcome: halfApplied ? "half-applied" : lost.length > 0 ? "lost" : "recovered",
    lost,
    durableUpdates: durable(log).records.filter((r) => r.kind === "update").length,
    replayed: replayed ?? 0,
  };
}
