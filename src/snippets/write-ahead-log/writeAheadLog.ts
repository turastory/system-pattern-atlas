/**
 * The write-ahead log rules, small enough to read: log a change before the data page that holds
 * it may reach disk, make COMMIT wait for its log record to be flushed, and after a crash redo
 * every logged change the disk page does not have yet, starting at the last checkpoint's redo
 * point. PostgreSQL calls this roll-forward recovery (REDO); each page remembers the LSN of the
 * last record applied to it, so replaying a record twice changes nothing.
 *
 * PostgreSQL and InnoDB implement this for you. This file is the model behind the atlas stage.
 */

export type Lsn = number;

export type LogRecord =
  | {
      readonly lsn: Lsn;
      readonly kind: "update";
      readonly tx: string;
      readonly page: string;
      readonly value: number;
    }
  | { readonly lsn: Lsn; readonly kind: "commit"; readonly tx: string };

export interface Page {
  readonly value: number;
  /** LSN of the last log record applied to this page (pd_lsn in PostgreSQL). */
  readonly lsn: Lsn;
}

export type Pages = Readonly<Record<string, Page>>;

export interface Log {
  /** Records in LSN order; those at or below `flushed` are on disk. */
  readonly records: readonly LogRecord[];
  readonly flushed: Lsn;
}

export const emptyLog: Log = { records: [], flushed: 0 };

/** Appends a record in memory (wal_buffers) and returns its LSN. */
export function append(
  log: Log,
  record:
    { kind: "update"; tx: string; page: string; value: number } | { kind: "commit"; tx: string },
): { log: Log; lsn: Lsn } {
  const lsn = (log.records.at(-1)?.lsn ?? 0) + 1;
  return { log: { ...log, records: [...log.records, { ...record, lsn } as LogRecord] }, lsn };
}

/** Writes and fsyncs the log up to `upTo` (everything by default). */
export function flush(log: Log, upTo: Lsn = log.records.at(-1)?.lsn ?? 0): Log {
  return { ...log, flushed: Math.max(log.flushed, upTo) };
}

/** The WAL rule: a data page may be written only after the log records it reflects are flushed. */
export function mayWritePage(page: Page, log: Log): boolean {
  return page.lsn <= log.flushed;
}

/** What survives a crash: the flushed part of the log. */
export function durable(log: Log): Log {
  return {
    records: log.records.filter((record) => record.lsn <= log.flushed),
    flushed: log.flushed,
  };
}

/**
 * Crash recovery: replays every durable update at or after `redoFrom` (the checkpoint's redo
 * point) that a page does not have yet. Returns the pages and how many records were applied.
 */
export function redo(disk: Pages, log: Log, redoFrom: Lsn): { pages: Pages; applied: number } {
  const pages: Record<string, Page> = { ...disk };
  let applied = 0;
  for (const record of durable(log).records) {
    if (record.kind !== "update" || record.lsn < redoFrom) continue;
    const page = pages[record.page] ?? { value: 0, lsn: 0 };
    if (record.lsn <= page.lsn) continue;
    pages[record.page] = { value: record.value, lsn: record.lsn };
    applied += 1;
  }
  return { pages, applied };
}

/** Transactions whose commit record is durable. */
export function committed(log: Log): string[] {
  return durable(log)
    .records.filter((record) => record.kind === "commit")
    .map((record) => record.tx);
}
