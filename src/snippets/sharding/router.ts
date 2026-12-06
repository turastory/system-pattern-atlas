/**
 * An application-level shard router: every query names its shard key, and the router picks the
 * database that holds the row.
 *
 * - `rangePicker` sends a key to the first range whose upper bound is above it. Neighbouring keys
 *   stay on one shard, but ever-growing keys (sequential ids, timestamps) all land on the last.
 * - `hashPicker` takes hash(key) mod N. Keys spread evenly, but changing N moves most of them.
 * - `logicalPicker` hashes into a fixed number of logical shards and looks the physical database
 *   up in a placement table. Adding a database moves whole logical shards and changes only the
 *   table, the way Instagram and Notion place Postgres schemas.
 *
 * `scatter` asks every shard and merges the answers, for queries without the shard key. It waits
 * for the slowest shard. The recorded sharding runs on this page call this file against four and
 * five PostgreSQL 17 containers.
 */
export type Row = Record<string, unknown>;

export interface Db {
  /** Runs one statement with positional parameters ($1, $2...) and returns its rows. */
  query(sql: string, params?: readonly unknown[]): Promise<readonly Row[]>;
}

/** Shard index for a shard key. */
export type ShardPicker = (key: string) => number;

/** FNV-1a over the UTF-16 code units, then the murmur3 finalizer so close keys spread out. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function hashPicker(shards: number): ShardPicker {
  return (key) => hash32(key) % shards;
}

/** `upperBounds[i]` is the first numeric key that no longer belongs to shard i; the last is open. */
export function rangePicker(upperBounds: readonly number[]): ShardPicker {
  return (key) => {
    const value = Number(key);
    const index = upperBounds.findIndex((bound) => value < bound);
    return index === -1 ? upperBounds.length : index;
  };
}

/** `placement[logical]` is the physical shard that holds that logical shard. */
export function logicalPicker(placement: readonly number[]): ShardPicker {
  return (key) => placement[hash32(key) % placement.length]!;
}

/** Placement for `logical` shards over `physical` databases, round robin. */
export function roundRobin(logical: number, physical: number): number[] {
  return Array.from({ length: logical }, (_, i) => i % physical);
}

/**
 * Placement after adding one database: takes logical shards from the fullest databases until
 * every database holds floor or ceil of logical / physical. Returns the new table.
 */
export function addDatabase(placement: readonly number[]): number[] {
  const physical = Math.max(...placement) + 2;
  const next = [...placement];
  const target = Math.floor(placement.length / physical);
  const counts = new Array<number>(physical).fill(0);
  for (const shard of next) counts[shard]!++;
  while (counts[physical - 1]! < target) {
    const fullest = counts.indexOf(Math.max(...counts.slice(0, -1)));
    const logical = next.lastIndexOf(fullest);
    next[logical] = physical - 1;
    counts[fullest]!--;
    counts[physical - 1]!++;
  }
  return next;
}

export class ShardRouter {
  readonly shards: readonly Db[];
  readonly pick: ShardPicker;

  constructor(shards: readonly Db[], pick: ShardPicker) {
    this.shards = shards;
    this.pick = pick;
  }

  /** The database that holds rows with this shard key. */
  forKey(key: string): Db {
    return this.shards[this.pick(key)]!;
  }

  /** One query on the one shard that holds `key`. */
  one(key: string, sql: string, params: readonly unknown[] = []): Promise<readonly Row[]> {
    return this.forKey(key).query(sql, params);
  }

  /** The same query on every shard at once, results in shard order. Waits for the slowest. */
  async scatter(sql: string, params: readonly unknown[] = []): Promise<readonly Row[][]> {
    return Promise.all(this.shards.map(async (db) => [...(await db.query(sql, params))]));
  }
}

/**
 * Merges per-shard lists that are each sorted by `compare` and keeps the first `limit`. A
 * cross-shard "newest 20" asks every shard for 20 rows, then throws most of them away here.
 */
export function mergeTop(
  lists: readonly (readonly Row[])[],
  compare: (a: Row, b: Row) => number,
  limit: number,
): Row[] {
  return lists.flat().sort(compare).slice(0, limit);
}
