/**
 * A lock on Redis as the Redis docs describe it, used as is by the recorded runs on this page:
 * - Acquire: SET key value NX PX ttl. The value is random and unique to this client and request.
 * - Release: a script that deletes the key only while it still holds this value (release.lua).
 *   A plain DEL could delete a lock that expired and was taken by another client.
 * - Redlock: the same SET on N independent Redis masters in parallel, each with a short
 *   timeout. The lock counts only when a majority answered OK and the time spent is less than
 *   the TTL; what is left of the TTL, minus a drift margin, is how long it may be used. On
 *   failure it releases every instance.
 * None of this stops a holder that pauses past the TTL from acting on the resource: the store
 * must check a fencing token for that, which Redis locks do not hand out.
 */

/** release.lua, inlined so the client needs no file access. */
export const RELEASE_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end`;

/** The two commands a lock needs from one Redis instance. */
export interface RedisCommands {
  /** SET key value NX PX ttlMs: true on OK, false on a nil reply. */
  setNxPx(key: string, value: string, ttlMs: number): Promise<boolean>;
  /** EVAL script with keys and args; the integer reply. */
  evalInt(script: string, keys: readonly string[], args: readonly string[]): Promise<number>;
}

/** A value unique to this client and request: its name and 20 random bytes as hex. */
export function lockValue(owner: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return `${owner}:${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export async function acquire(
  redis: RedisCommands,
  key: string,
  value: string,
  ttlMs: number,
): Promise<boolean> {
  if (!(ttlMs > 0)) throw new RangeError("ttlMs must be > 0");
  return redis.setNxPx(key, value, ttlMs);
}

/** True when this client's lock was deleted; false when it had expired or belongs to another. */
export async function release(redis: RedisCommands, key: string, value: string): Promise<boolean> {
  return (await redis.evalInt(RELEASE_SCRIPT, [key], [value])) === 1;
}

export function quorum(instances: number): number {
  return Math.floor(instances / 2) + 1;
}

export interface RedlockOptions {
  /** Per-instance limit, small next to the TTL, so a dead instance costs little. */
  readonly timeoutMs: number;
  /** Subtracted from the validity for clock drift between processes. */
  readonly driftMs: number;
  /** A monotonic clock in ms. */
  readonly now?: () => number;
}

export interface RedlockResult {
  readonly acquired: boolean;
  /** Instances that answered OK. */
  readonly votes: number;
  readonly elapsedMs: number;
  /** How long the lock may be used from now: ttl - elapsed - drift (<= 0 when not acquired). */
  readonly validityMs: number;
}

function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => (timer = setTimeout(() => resolve(fallback), ms)));
  return Promise.race([promise.catch(() => fallback), late]).finally(() => clearTimeout(timer));
}

export async function redlockAcquire(
  instances: readonly RedisCommands[],
  key: string,
  value: string,
  ttlMs: number,
  { timeoutMs, driftMs, now = () => performance.now() }: RedlockOptions,
): Promise<RedlockResult> {
  if (!(timeoutMs > 0 && timeoutMs < ttlMs))
    throw new RangeError("timeoutMs must be in (0, ttlMs)");
  const start = now();
  const answers = await Promise.all(
    instances.map((redis) => within(redis.setNxPx(key, value, ttlMs), timeoutMs, false)),
  );
  const votes = answers.filter(Boolean).length;
  const elapsedMs = now() - start;
  const validityMs = ttlMs - elapsedMs - driftMs;
  const acquired = votes >= quorum(instances.length) && validityMs > 0;
  if (!acquired) await redlockRelease(instances, key, value, timeoutMs);
  return { acquired, votes, elapsedMs, validityMs: acquired ? validityMs : 0 };
}

/** Releases on every instance, including those that did not answer OK. Returns the deletions. */
export async function redlockRelease(
  instances: readonly RedisCommands[],
  key: string,
  value: string,
  timeoutMs: number,
): Promise<number> {
  const deleted = await Promise.all(
    instances.map((redis) => within(release(redis, key, value), timeoutMs, false)),
  );
  return deleted.filter(Boolean).length;
}
