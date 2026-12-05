/**
 * Write-behind over a cache (Redis) in front of a database (PostgreSQL), used as is by the
 * recorded runs on this page. Two places to keep the writes that the database has not seen:
 * - WriteBehindBuffer: a map in the application's memory. write() sets the cache, records the
 *   key and acknowledges; flush() writes the latest value of each key in one statement. Writes
 *   to the same key between flushes are coalesced. A process that dies before flush() loses
 *   every acknowledged write still in the map.
 * - DurableQueue: the cache write and a queue entry in one Redis transaction (MULTI SET XADD
 *   EXEC), read back by a consumer group. drain() acknowledges entries (XACK) only after the
 *   database commit, so a flusher that dies keeps them pending and reads them again (ID 0)
 *   after a restart. That is at-least-once: the upsert must tolerate a repeated or older row.
 *
 * Versions must grow per key across restarts (from the request, or a database sequence).
 * UPSERT_MANY_SQL keeps the row with the higher version, so a late or repeated batch cannot
 * overwrite a newer value.
 */

export const UPSERT_MANY_SQL =
  "INSERT INTO items (id, value, version) SELECT * FROM unnest($1::text[], $2::text[], $3::bigint[]) ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value, version = EXCLUDED.version WHERE items.version < EXCLUDED.version";

export interface Row {
  readonly key: string;
  readonly value: string;
  readonly version: number;
}

/** The database: UPSERT_MANY_SQL on PostgreSQL, one statement and transaction per batch. */
export interface BatchStore {
  upsertMany(rows: readonly Row[]): Promise<void>;
}

/** The cache write that acknowledges a write: SET on Redis. */
export interface Cache {
  set(key: string, value: string): Promise<void>;
}

/** The latest row of each key, in the order keys first appear. */
export function coalesce(rows: readonly Row[]): Row[] {
  const latest = new Map<string, Row>();
  for (const row of rows) {
    const seen = latest.get(row.key);
    if (!seen || seen.version < row.version) latest.set(row.key, row);
  }
  return [...latest.values()];
}

export class WriteBehindBuffer {
  private readonly pending = new Map<string, Row>();
  private readonly store: BatchStore;
  private readonly cache: Cache;
  private readonly maxBatch: number;

  constructor(store: BatchStore, cache: Cache, maxBatch = 500) {
    this.store = store;
    this.cache = cache;
    this.maxBatch = maxBatch;
  }

  /** Keys waiting for the database. */
  get size(): number {
    return this.pending.size;
  }

  /** Acknowledged once the cache has the value; the database gets it at the next flush. */
  async write(key: string, value: string, version: number): Promise<void> {
    await this.cache.set(key, value);
    const seen = this.pending.get(key);
    if (!seen || seen.version < version) this.pending.set(key, { key, value, version });
  }

  /** Writes up to maxBatch keys in one statement; on failure puts them back unless newer. */
  async flush(): Promise<number> {
    const batch = [...this.pending.values()].slice(0, this.maxBatch);
    if (batch.length === 0) return 0;
    for (const row of batch) this.pending.delete(row.key);
    try {
      await this.store.upsertMany(batch);
      return batch.length;
    } catch (error) {
      for (const row of batch) {
        const newer = this.pending.get(row.key);
        if (!newer || newer.version < row.version) this.pending.set(row.key, row);
      }
      throw error;
    }
  }
}

/** A queue entry: its id in the queue and the row. */
export interface QueueEntry {
  readonly id: string;
  readonly row: Row;
}

/** A Redis stream with one consumer group, as the recorded runs use it. */
export interface DurableQueue {
  /** MULTI, SET key value, XADD stream * key value version, EXEC. */
  append(row: Row): Promise<void>;
  /** XREADGROUP ... STREAMS stream 0: entries delivered to this consumer and not acknowledged. */
  readPending(count: number): Promise<QueueEntry[]>;
  /** XREADGROUP ... STREAMS stream >: entries never delivered. */
  readNew(count: number): Promise<QueueEntry[]>;
  /** XACK stream group id... */
  ack(ids: readonly string[]): Promise<void>;
}

/** Acknowledged once Redis has both the value and the queue entry. */
export async function writeDurably(queue: DurableQueue, row: Row): Promise<void> {
  await queue.append(row);
}

/**
 * One flush: pending entries first (left by a flusher that died), else new ones. The batch is
 * coalesced, committed, then acknowledged. Returns the entries and rows written.
 */
export async function drain(
  queue: DurableQueue,
  store: BatchStore,
  count = 1000,
): Promise<{ entries: number; rows: number; pending: boolean }> {
  let entries = await queue.readPending(count);
  const pending = entries.length > 0;
  if (!pending) entries = await queue.readNew(count);
  if (entries.length === 0) return { entries: 0, rows: 0, pending };
  const rows = coalesce(entries.map((entry) => entry.row));
  await store.upsertMany(rows);
  await queue.ack(entries.map((entry) => entry.id));
  return { entries: entries.length, rows: rows.length, pending };
}
