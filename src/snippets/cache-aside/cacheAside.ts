/**
 * Cache-aside on Redis, used as is by the recorded runs on this page:
 * - Read: GET the key. On a miss, load from the database, SET the value with a TTL and return it.
 * - Write: update the database first, then DEL the key. The next read loads the new value.
 * - Lease: on a miss, take a lease token for the key (SET lease:key token NX PX). Only the reader
 *   still holding the token may fill the key (lease-set.lua), and the invalidation deletes the
 *   lease along with the key, so a reader that loaded before the write cannot put the old value
 *   back. A reader that finds another reader's lease waits and reads the cache again instead of
 *   going to the database. This follows the leases Facebook added to memcached (NSDI 2013).
 */

/** lease-set.lua, inlined so the client needs no file access. */
export const LEASE_SET_SCRIPT = `if redis.call("get", KEYS[2]) == ARGV[1] then
  redis.call("set", KEYS[1], ARGV[2], "PX", ARGV[3])
  redis.call("del", KEYS[2])
  return 1
end
return 0`;

/** The commands cache-aside needs from Redis. */
export interface CacheCommands {
  /** GET key: the value, or null on a miss. */
  get(key: string): Promise<string | null>;
  /** SET key value PX ttlMs. */
  setPx(key: string, value: string, ttlMs: number): Promise<void>;
  /** SET key value NX PX ttlMs: true on OK, false on a nil reply. */
  setNxPx(key: string, value: string, ttlMs: number): Promise<boolean>;
  /** DEL keys: how many keys were deleted. */
  del(...keys: string[]): Promise<number>;
  /** EVAL script with keys and args; the integer reply. */
  evalInt(script: string, keys: readonly string[], args: readonly string[]): Promise<number>;
}

export type Load = (key: string) => Promise<string>;

export interface ReadResult {
  readonly value: string;
  readonly hit: boolean;
}

/** The key that holds the lease token for `key`. */
export const leaseKey = (key: string) => `lease:${key}`;

/** Read through the cache: GET, and on a miss load and SET with a TTL. */
export async function readAside(
  cache: CacheCommands,
  key: string,
  load: Load,
  ttlMs: number,
): Promise<ReadResult> {
  const cached = await cache.get(key);
  if (cached !== null) return { value: cached, hit: true };
  const value = await load(key);
  await cache.setPx(key, value, ttlMs);
  return { value, hit: false };
}

/** Update the database, then delete the cached copy. */
export async function writeThenInvalidate(
  cache: CacheCommands,
  key: string,
  write: () => Promise<void>,
): Promise<number> {
  await write();
  return cache.del(key, leaseKey(key));
}

export interface LeaseOptions {
  readonly ttlMs: number;
  /** How long a lease lasts if its holder never fills the key. */
  readonly leaseMs: number;
  /** Wait between cache reads while another reader holds the lease. */
  readonly retryMs: number;
  /** Cache reads before loading without a lease. */
  readonly maxRetries: number;
  readonly sleep?: (ms: number) => Promise<void>;
  /** A token unique to this reader and miss. */
  readonly token?: () => string;
}

export interface LeaseReadResult extends ReadResult {
  /** Cache reads that found another reader's lease before this result. */
  readonly waits: number;
  /** Whether this reader loaded from the database. */
  readonly loaded: boolean;
  /** Whether lease-set.lua stored the loaded value (false: the lease was gone). */
  readonly stored: boolean;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/** Read with a lease: one reader per key loads, the rest wait for its value. */
export async function readWithLease(
  cache: CacheCommands,
  key: string,
  load: Load,
  options: LeaseOptions,
): Promise<LeaseReadResult> {
  const sleep = options.sleep ?? defaultSleep;
  for (let waits = 0; ; waits += 1) {
    const cached = await cache.get(key);
    if (cached !== null) return { value: cached, hit: true, waits, loaded: false, stored: false };
    const token = (options.token ?? randomToken)();
    const leased = await cache.setNxPx(leaseKey(key), token, options.leaseMs);
    if (leased) {
      // The previous holder may have stored the value and released its lease between this
      // reader's miss and its SET NX: check again before querying the database.
      const filled = await cache.get(key);
      if (filled !== null) return { value: filled, hit: true, waits, loaded: false, stored: false };
    }
    if (leased || waits >= options.maxRetries) {
      const value = await load(key);
      const stored = leased
        ? (await cache.evalInt(
            LEASE_SET_SCRIPT,
            [key, leaseKey(key)],
            [token, value, String(options.ttlMs)],
          )) === 1
        : false;
      return { value, hit: false, waits, loaded: true, stored };
    }
    await sleep(options.retryMs);
  }
}
