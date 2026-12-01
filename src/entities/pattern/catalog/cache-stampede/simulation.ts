import { createRng } from "@/shared/sim/rng";
import { decide, type Entry, type StampedePolicy } from "@/snippets/cache-stampede/stampede";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): one hot key, two runs side by side.
 * - Start: 200 requests a second read a cached page; the cache answers them all.
 * - Event: the entry expires (proxy_cache_valid runs out).
 * - Notice: without proxy_cache_lock every request in the next 500 ms misses and queries the
 *   database (100 queries for one value, the pool backs up for seconds). With the lock, one
 *   query runs and the rest wait for it.
 */

/**
 * Cache stampede simulation: requests for one hot key go through a cache to a database. Every
 * read is answered by decide() from the TypeScript example, so the stage shows what that code
 * does. Parameter names follow nginx (proxy_cache_*) and the XFetch paper (beta).
 *
 * Model rules (one tick is 50 ms):
 * - Requests arrive at a steady `requestsPerSecond`.
 * - A recomputation is one database query that takes `recomputeMs` once it starts. The database
 *   runs up to `dbPool` queries at a time (a connection pool) and queues the rest first in,
 *   first out.
 * - With proxy_cache_lock, one request loads a missing or expired key and the others wait. A
 *   waiter that has waited proxy_cache_lock_timeout queries the database itself and its result
 *   is not cached. If the loading query has run longer than proxy_cache_lock_age, the next
 *   request may load too.
 * - With proxy_cache_use_stale updating (and proxy_cache_background_update), an expired value is
 *   served at once and one background query updates it. A cold key has nothing stale to serve.
 * - With beta > 0, XFetch may pick a request to recompute before expiry; that request waits for
 *   its query, the others keep getting the cached value.
 * - The cached value's delta (XFetch) is the time from issuing the query to its result.
 */

export const TICK_MS = 50;
/** In the "expiry" scenario the warm entry expires here. */
export const EXPIRES_AT_MS = 2000;

export type Scenario = "expiry" | "cold-start";

export interface SimulationParams {
  readonly scenario: Scenario;
  readonly requestsPerSecond: number;
  /** proxy_cache_valid: how long a loaded value stays fresh. */
  readonly proxyCacheValidMs: number;
  readonly proxyCacheLock: boolean;
  readonly proxyCacheLockTimeoutMs: number;
  readonly proxyCacheLockAgeMs: number;
  /** proxy_cache_use_stale updating + proxy_cache_background_update on. */
  readonly useStaleUpdating: boolean;
  /** XFetch beta; 0 turns early recomputation off. */
  readonly beta: number;
  /** Time one query takes once the database starts it. */
  readonly recomputeMs: number;
  /** Queries the database runs at once. */
  readonly dbPool: number;
}

/** The names the stage labels the parameters with. */
export const CONFIG_NAMES = {
  scenario: "scenario",
  requestsPerSecond: "requests/s",
  proxyCacheValidMs: "proxy_cache_valid",
  proxyCacheLock: "proxy_cache_lock",
  proxyCacheLockTimeoutMs: "proxy_cache_lock_timeout",
  proxyCacheLockAgeMs: "proxy_cache_lock_age",
  useStaleUpdating: "proxy_cache_use_stale updating",
  beta: "beta (XFetch)",
  recomputeMs: "recompute time",
  dbPool: "DB pool",
} as const satisfies Record<keyof SimulationParams, string>;

/** nginx defaults for the lock and the TTL from the nginx.conf example. */
export const DEFAULT_PARAMS: SimulationParams = {
  scenario: "expiry",
  requestsPerSecond: 200,
  proxyCacheValidMs: 10_000,
  proxyCacheLock: false,
  proxyCacheLockTimeoutMs: 5000,
  proxyCacheLockAgeMs: 5000,
  useStaleUpdating: false,
  beta: 0,
  recomputeMs: 500,
  dbPool: 10,
};

export type CacheState = "fresh" | "expired" | "empty";
export type QueryKind = "load" | "early" | "background" | "uncached";

export interface Query {
  readonly id: number;
  readonly kind: QueryKind;
  readonly issuedAt: number;
  startedAt: number | null;
  finishesAt: number | null;
  /** Whether its result goes into the cache. */
  readonly caches: boolean;
}

interface Waiting {
  readonly arrivedAt: number;
  /** The query this request waits for: its own, or the loader's under the lock. */
  query: Query;
  /** Waiting on another request's load (proxy_cache_lock). */
  onLock: boolean;
}

export interface Tick {
  readonly at: number;
  readonly cache: CacheState;
  readonly arrived: number;
  /** Answered from the cache, fresh. */
  readonly hits: number;
  /** Answered from the cache, expired (proxy_cache_use_stale updating). */
  readonly stale: number;
  /** New database queries in this tick. */
  readonly queries: number;
  /** Requests answered after waiting for a query. */
  readonly answered: number;
  readonly dbRunning: number;
  readonly dbQueued: number;
  /** Requests still waiting at the end of the tick. */
  readonly waiting: number;
}

export interface Totals {
  readonly requests: number;
  readonly hits: number;
  readonly stale: number;
  /** Database queries for this one key; the stampede size. */
  readonly queries: number;
  readonly queriesByKind: Readonly<Record<QueryKind, number>>;
  readonly maxLatencyMs: number;
  /** When the database last had work, or 0. */
  readonly dbBusyUntil: number;
}

export class CacheStampedeSimulation {
  now = 0;
  readonly params: SimulationParams;
  readonly ticks: Tick[] = [];
  entry: Entry<number> | undefined;
  private readonly policy: StampedePolicy;
  private readonly random: () => number;
  private readonly running: Query[] = [];
  private readonly queued: Query[] = [];
  private readonly waiting: Waiting[] = [];
  private nextId = 1;
  private credit = 0;
  private version = 0;
  private counts = { requests: 0, hits: 0, stale: 0, maxLatencyMs: 0, dbBusyUntil: 0 };
  private readonly byKind: Record<QueryKind, number> = {
    load: 0,
    early: 0,
    background: 0,
    uncached: 0,
  };

  constructor(params: SimulationParams, seed = 1) {
    this.params = { ...params };
    this.random = createRng(seed);
    this.policy = {
      lock: params.proxyCacheLock,
      serveStale: params.useStaleUpdating,
      beta: params.beta,
    };
    if (params.scenario === "expiry") {
      this.entry = { value: 0, expiresAt: EXPIRES_AT_MS, deltaMs: params.recomputeMs };
    }
  }

  cacheState(): CacheState {
    if (this.entry === undefined) return "empty";
    return this.now < this.entry.expiresAt ? "fresh" : "expired";
  }

  /** Queries in flight that fill the cache (the lock holder, a background or early update). */
  private loader(): Query | undefined {
    const all = [...this.running, ...this.queued].filter((query) => query.caches);
    return all.sort((left, right) => right.issuedAt - left.issuedAt)[0];
  }

  /** Whether another request counts as loading the key now (nginx's "updating" state). */
  private loading(): boolean {
    const loader = this.loader();
    if (loader === undefined) return false;
    if (!this.params.proxyCacheLock) return true;
    return this.now - loader.issuedAt < this.params.proxyCacheLockAgeMs;
  }

  private issue(kind: QueryKind): Query {
    const query: Query = {
      id: this.nextId++,
      kind,
      issuedAt: this.now,
      startedAt: null,
      finishesAt: null,
      caches: kind !== "uncached",
    };
    this.byKind[kind] += 1;
    this.queued.push(query);
    return query;
  }

  private answer(arrivedAt: number, at: number): void {
    this.counts.maxLatencyMs = Math.max(this.counts.maxLatencyMs, at - arrivedAt);
  }

  private startQueued(at: number): void {
    while (this.running.length < this.params.dbPool && this.queued.length > 0) {
      const query = this.queued.shift()!;
      query.startedAt = at;
      query.finishesAt = at + this.params.recomputeMs;
      this.running.push(query);
    }
  }

  /** Queries the database is running, then the ones waiting for a pool slot. */
  queries(): { readonly running: readonly Query[]; readonly queued: readonly Query[] } {
    return { running: this.running, queued: this.queued };
  }

  step(): Tick {
    const start = this.now;
    const end = start + TICK_MS;
    const before = this.nextId;
    let arrived = 0;
    let hits = 0;
    let stale = 0;
    let answered = 0;

    // 1. New requests.
    this.credit += (this.params.requestsPerSecond * TICK_MS) / 1000;
    while (this.credit >= 1) {
      this.credit -= 1;
      arrived += 1;
      this.counts.requests += 1;
      const decision = decide(this.entry, start, this.loading(), this.policy, this.random);
      switch (decision) {
        case "hit":
          hits += 1;
          break;
        case "stale":
          stale += 1;
          break;
        case "stale-refresh":
          stale += 1;
          this.issue("background");
          break;
        case "wait":
          this.waiting.push({ arrivedAt: start, query: this.loader()!, onLock: true });
          break;
        case "refresh-early":
          this.waiting.push({ arrivedAt: start, query: this.issue("early"), onLock: false });
          break;
        case "load":
          this.waiting.push({ arrivedAt: start, query: this.issue("load"), onLock: false });
          break;
      }
    }

    // 2. proxy_cache_lock_timeout: a waiter goes to the database itself, uncached.
    for (const waiter of this.waiting) {
      if (waiter.onLock && start - waiter.arrivedAt >= this.params.proxyCacheLockTimeoutMs) {
        waiter.query = this.issue("uncached");
        waiter.onLock = false;
      }
    }

    // 3. The database starts queued queries while the pool has room, then finishes due ones.
    this.startQueued(start);
    const done = this.running.filter((query) => (query.finishesAt ?? end) <= end);
    for (const query of done) {
      const finishedAt = query.finishesAt ?? end;
      this.running.splice(this.running.indexOf(query), 1);
      this.counts.dbBusyUntil = Math.max(this.counts.dbBusyUntil, finishedAt);
      if (query.caches) {
        this.version += 1;
        this.entry = {
          value: this.version,
          expiresAt: finishedAt + this.params.proxyCacheValidMs,
          deltaMs: finishedAt - query.issuedAt,
        };
      }
      for (let index = this.waiting.length - 1; index >= 0; index -= 1) {
        const waiter = this.waiting[index]!;
        if (waiter.query !== query) continue;
        this.answer(waiter.arrivedAt, finishedAt);
        this.waiting.splice(index, 1);
        answered += 1;
      }
    }
    // Pool slots freed in this tick start their next query at the end of it.
    this.startQueued(end);

    this.counts.hits += hits;
    this.counts.stale += stale;
    this.now = end;
    const tick: Tick = {
      at: start,
      cache: this.cacheState(),
      arrived,
      hits,
      stale,
      queries: this.nextId - before,
      answered,
      dbRunning: this.running.length,
      dbQueued: this.queued.length,
      waiting: this.waiting.length,
    };
    this.ticks.push(tick);
    return tick;
  }

  advance(ms: number): void {
    const until = this.now + ms;
    while (this.now < until) this.step();
  }

  totals(): Totals {
    return {
      requests: this.counts.requests,
      hits: this.counts.hits,
      stale: this.counts.stale,
      queries: this.nextId - 1,
      queriesByKind: { ...this.byKind },
      maxLatencyMs: this.counts.maxLatencyMs,
      dbBusyUntil: this.counts.dbBusyUntil,
    };
  }
}

/** The scenario the catalog thumbnail replays: one expiry without and with proxy_cache_lock. */
export const THUMBNAIL_SCENARIO = {
  runs: [
    { ...DEFAULT_PARAMS, proxyCacheLock: false },
    { ...DEFAULT_PARAMS, proxyCacheLock: true },
  ],
  /** Sim time shown per loop; the stampede drains by about 7.5 s. */
  periodMs: 9000,
  /** Shown when motion is reduced: the query pile-up at its height. */
  stillAtMs: 2600,
} as const satisfies { runs: readonly SimulationParams[]; periodMs: number; stillAtMs: number };
