/**
 * Write-through over a cache (Redis) in front of a database (PostgreSQL), used as is by the
 * recorded runs on this page:
 * - write: the database first, then the cache, in the same request. A failed database write
 *   throws before the cache is touched, so the cache never holds a value the database lacks.
 * - When the cache write fails after the commit, the cache still holds the old value. With
 *   onCacheFailure "delete" the key is deleted, so the next read misses and goes to the
 *   database. If the delete fails too, only a TTL ends the stale value.
 * - read: the cache, and on a miss the database, putting the value back with the same TTL.
 *   Writers that update the database without this function leave the cache stale until the
 *   TTL ends.
 */

export const UPSERT_SQL =
  "INSERT INTO items (id, value) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value";
export const SELECT_SQL = "SELECT value FROM items WHERE id = $1";

/** The database: UPSERT_SQL and SELECT_SQL on PostgreSQL. */
export interface Store {
  upsert(key: string, value: string): Promise<void>;
  read(key: string): Promise<string | undefined>;
}

/** The cache: SET (with PX when ttlMs is given), GET and DEL on Redis. */
export interface Cache {
  set(key: string, value: string, ttlMs?: number): Promise<void>;
  get(key: string): Promise<string | undefined>;
  del(key: string): Promise<void>;
}

export interface WriteThroughOptions {
  /** Expiry of every cached value in ms; undefined keeps values until the next write. */
  readonly ttlMs?: number;
  /** What to do when the cache write fails after the commit. Default "delete". */
  readonly onCacheFailure?: "delete" | "keep";
}

/** What the cache holds for the key after the write: the new value, nothing, or the old one. */
export type CacheOutcome = "set" | "deleted" | "stale";

export async function writeThrough(
  store: Store,
  cache: Cache,
  key: string,
  value: string,
  options: WriteThroughOptions = {},
): Promise<CacheOutcome> {
  await store.upsert(key, value);
  try {
    await cache.set(key, value, options.ttlMs);
    return "set";
  } catch {
    if (options.onCacheFailure === "keep") return "stale";
    try {
      await cache.del(key);
      return "deleted";
    } catch {
      return "stale";
    }
  }
}

/** Read from the cache; on a miss read the database and cache the value again. */
export async function readCached(
  store: Store,
  cache: Cache,
  key: string,
  ttlMs?: number,
): Promise<string | undefined> {
  const hit = await cache.get(key);
  if (hit !== undefined) return hit;
  const value = await store.read(key);
  if (value !== undefined) await cache.set(key, value, ttlMs).catch(() => undefined);
  return value;
}
