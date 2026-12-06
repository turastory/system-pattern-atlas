/**
 * The workload of the recorded eviction runs on this page, used as is by
 * research/verify/cache-eviction/run.mjs:
 * - zipfKeys: a seeded stream of key ranks where rank r is asked for in proportion to
 *   1 / r^s. A few keys take most requests, the way the Redis docs describe a power-law
 *   access pattern.
 * - cacheAsideRead: a cache-aside read. GET; on a miss, load the value and SET it, so the
 *   eviction policy decides which keys stay once memory is full.
 * - hitRatio: hits over all reads in a window, the share INFO stats reports as
 *   keyspace_hits / (keyspace_hits + keyspace_misses).
 */

/** A small seeded random source (mulberry32), so every policy sees the same requests. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a sampler of ranks 0..keys-1 with P(rank r) proportional to 1 / (r + 1)^s.
 * The cumulative table is built once; each draw is a binary search.
 */
export function zipfKeys(keys: number, s: number, seed: number): () => number {
  const cumulative = new Float64Array(keys);
  let total = 0;
  for (let rank = 0; rank < keys; rank++) {
    total += 1 / Math.pow(rank + 1, s);
    cumulative[rank] = total;
  }
  const random = seededRandom(seed);
  return () => {
    const target = random() * total;
    let low = 0;
    let high = keys - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (cumulative[mid]! < target) low = mid + 1;
      else high = mid;
    }
    return low;
  };
}

/** Share of all requests that go to the `top` most popular ranks. */
export function zipfShare(keys: number, s: number, top: number): number {
  let all = 0;
  let head = 0;
  for (let rank = 0; rank < keys; rank++) {
    const weight = 1 / Math.pow(rank + 1, s);
    all += weight;
    if (rank < top) head += weight;
  }
  return head / all;
}

/** The cache: GET and SET on Redis (SET may carry an expiry in seconds). */
export interface Cache {
  get(key: string): Promise<string | null>;
  /** Resolves false when the cache refused the write (noeviction at maxmemory: OOM). */
  set(key: string, value: string, ttlSeconds?: number): Promise<boolean>;
}

export interface ReadResult {
  readonly hit: boolean;
  /** False when the value was loaded but the cache refused to keep it. */
  readonly stored: boolean;
  readonly value: string;
}

/** Cache-aside read: the cache first, and on a miss the loader, then SET. */
export async function cacheAsideRead(
  cache: Cache,
  key: string,
  load: (key: string) => string,
  ttlSeconds?: number,
): Promise<ReadResult> {
  const cached = await cache.get(key);
  if (cached !== null) return { hit: true, stored: true, value: cached };
  const value = load(key);
  const stored = await cache.set(key, value, ttlSeconds);
  return { hit: false, stored, value };
}

/** Hits over reads; 0 for an empty window. */
export function hitRatio(hits: number, reads: number): number {
  return reads === 0 ? 0 : hits / reads;
}
