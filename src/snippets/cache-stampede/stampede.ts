/**
 * A read-through cache that keeps a hot key from sending a crowd of misses to the origin.
 *
 * Three switches, each one a known defense:
 * - lock: one request loads a missing or expired key; the others wait for its result
 *   (nginx proxy_cache_lock, Go singleflight; Facebook's memcache leases instead tell the
 *   others to wait a short time and retry).
 * - serveStale: an expired value is served while one request updates it
 *   (nginx proxy_cache_use_stale updating + proxy_cache_background_update, Varnish grace,
 *   Cache-Control stale-while-revalidate).
 * - beta: probabilistic early recomputation, XFetch from Vattani, Chierichetti and Lowenstein,
 *   "Optimal Probabilistic Cache Stampede Prevention" (VLDB 2015). 0 turns it off.
 */

export interface Entry<V> {
  readonly value: V;
  readonly expiresAt: number;
  /** How long the last recomputation took (the paper's delta). */
  readonly deltaMs: number;
}

export interface StampedePolicy {
  readonly lock: boolean;
  readonly serveStale: boolean;
  readonly beta: number;
}

export type Decision =
  /** A fresh value. */
  | "hit"
  /** A fresh value, and XFetch picked this request to recompute it now. */
  | "refresh-early"
  /** An expired value, served while another request updates it. */
  | "stale"
  /** An expired value; this request also starts the background update. */
  | "stale-refresh"
  /** Another request is loading the key; wait for its result. */
  | "wait"
  /** A miss: load from the origin and wait for it. */
  | "load";

/**
 * XFetch: recompute early when now - delta * beta * ln(u) >= expiry, u uniform in (0, 1].
 * The gap is exponential, scaled by the recomputation time; beta = 1 is the paper's default.
 */
export function shouldRecomputeEarly<V>(
  entry: Entry<V>,
  now: number,
  beta: number,
  random: () => number,
): boolean {
  if (beta <= 0) return false;
  return now - entry.deltaMs * beta * Math.log(1 - random()) >= entry.expiresAt;
}

/**
 * How to answer one read. `loading` tells whether another request is loading this key now.
 * Pure, so a simulation can run it tick by tick.
 */
export function decide<V>(
  entry: Entry<V> | undefined,
  now: number,
  loading: boolean,
  policy: StampedePolicy,
  random: () => number,
): Decision {
  if (entry === undefined) return loading && policy.lock ? "wait" : "load";
  if (now >= entry.expiresAt) {
    if (policy.serveStale) return loading ? "stale" : "stale-refresh";
    return loading && policy.lock ? "wait" : "load";
  }
  if (loading && policy.lock) return "hit";
  return shouldRecomputeEarly(entry, now, policy.beta, random) ? "refresh-early" : "hit";
}

/** An in-memory cache on top of decide(). One instance per process. */
export class StampedeCache<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly loads = new Map<string, Promise<V>>();

  constructor(
    private readonly policy: StampedePolicy,
    private readonly ttlMs: number,
    private readonly clock: () => number = Date.now,
    private readonly random: () => number = Math.random,
  ) {}

  async get(key: string, load: () => Promise<V>): Promise<V> {
    const entry = this.entries.get(key);
    const running = this.loads.get(key);
    const decision = decide(entry, this.clock(), running !== undefined, this.policy, this.random);
    switch (decision) {
      case "hit":
      case "stale":
        return entry!.value;
      case "stale-refresh":
        // A failed background update keeps serving the stale value.
        this.refresh(key, load).catch(() => undefined);
        return entry!.value;
      case "wait":
        return running!;
      case "load":
      case "refresh-early":
        return this.refresh(key, load);
    }
  }

  private refresh(key: string, load: () => Promise<V>): Promise<V> {
    const startedAt = this.clock();
    const pending = load()
      .then((value) => {
        const now = this.clock();
        this.entries.set(key, { value, expiresAt: now + this.ttlMs, deltaMs: now - startedAt });
        return value;
      })
      .finally(() => {
        if (this.loads.get(key) === pending) this.loads.delete(key);
      });
    this.loads.set(key, pending);
    return pending;
  }
}
