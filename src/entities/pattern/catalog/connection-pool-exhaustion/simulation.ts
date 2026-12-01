import {
  ConnectionPool,
  type Lease,
  type Ticket,
} from "@/snippets/connection-pool-exhaustion/pool";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: one app instance with a HikariCP pool of 10 connections (maximumPoolSize, default
 *   connectionTimeout 30000) serves /orders (100/s, 20 ms queries) and /reports (2/s, 200 ms).
 *   About 2.4 connections are busy on average; nobody waits.
 * - Event: at 2 s the /reports query turns slow (8 s, e.g. a missing index). Each report now
 *   holds its connection for 8 s; after five seconds the reports hold all 10.
 * - Notice: /orders queries stay 20 ms, but /orders requests wait in line for a connection, and
 *   that wait becomes their latency (seconds). The database is not busy; the pool is.
 */

/**
 * Connection pool exhaustion simulation: one app instance, one HikariCP pool (the TypeScript
 * example, pool.ts) in front of PostgreSQL. Parameters use HikariCP's property names and
 * PostgreSQL's statement_timeout.
 *
 * Model rules (one tick is 10 ms):
 * - /orders and /reports arrive at steady rates, spread evenly. Each request asks the pool for a
 *   connection and waits for one up to connectionTimeout; past that it fails.
 * - A request that gets a connection runs its query for the endpoint's query time, then gives
 *   the connection back. The database has room for every connection the pool opens, so a query
 *   takes the same time however many run at once.
 * - With statement_timeout set (PostgreSQL; 0 is off), a query longer than it is cancelled at
 *   statement_timeout: the request fails and the connection goes back to the pool.
 * - With reportPoolSize set, /reports borrow from a second pool of that size (a bulkhead);
 *   otherwise both endpoints share one pool.
 * - The leak trigger makes /orders skip close() on one request in leakEvery (an error path
 *   without finally). That connection never comes back. leakDetectionThreshold only logs it.
 */

export const TICK_MS = 10;
/** Width of a chart bucket. */
export const BUCKET_MS = 500;

export type Endpoint = "orders" | "reports";

export interface SimulationParams {
  /** HikariCP maximumPoolSize (default 10). */
  readonly maximumPoolSize: number;
  /** HikariCP connectionTimeout in ms (default 30000). */
  readonly connectionTimeout: number;
  /** HikariCP leakDetectionThreshold in ms (default 0, off). */
  readonly leakDetectionThreshold: number;
  /** PostgreSQL statement_timeout in ms (default 0, off). */
  readonly statementTimeout: number;
  /** maximumPoolSize of a separate /reports pool; null means /reports share the main pool. */
  readonly reportPoolSize: number | null;
  readonly ordersPerSecond: number;
  readonly reportsPerSecond: number;
  readonly ordersQueryMs: number;
  readonly reportsQueryMs: number;
}

/** The property each parameter maps to, for labels. */
export const CONFIG_NAMES = {
  maximumPoolSize: "maximumPoolSize",
  connectionTimeout: "connectionTimeout",
  leakDetectionThreshold: "leakDetectionThreshold",
  statementTimeout: "statement_timeout",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

/** HikariCP's and PostgreSQL's defaults. */
export const DEFAULT_PARAMS: SimulationParams = {
  maximumPoolSize: 10,
  connectionTimeout: 30_000,
  leakDetectionThreshold: 0,
  statementTimeout: 0,
  reportPoolSize: null,
  ordersPerSecond: 100,
  reportsPerSecond: 2,
  ordersQueryMs: 20,
  reportsQueryMs: 200,
};

/** The values in the config example (hikari.properties). */
export const PROTECTED_PARAMS: SimulationParams = {
  ...DEFAULT_PARAMS,
  connectionTimeout: 1000,
  leakDetectionThreshold: 5000,
  statementTimeout: 2000,
};

/** What the triggers change. */
export const SLOW_REPORT_QUERY_MS = 8000;
export const LEAK_EVERY = 50;

export type Trigger = "slow-report" | "leak";

export type Phase = "steady" | "waiting" | "timing-out";

export interface ConnectionView {
  /** Which pool: the shared one, or the /reports pool when reportPoolSize is set. */
  readonly pool: "main" | "reports";
  readonly id: number;
  /** null when idle. */
  readonly holder: Endpoint | null;
  /** How long the current holder has had it, in ms. */
  readonly heldMs: number;
  /** Borrowed by code that will never give it back. */
  readonly leaked: boolean;
  /** A leak warning was logged for it. */
  readonly leakReported: boolean;
}

export interface WaiterView {
  readonly pool: "main" | "reports";
  readonly endpoint: Endpoint;
  readonly waitedMs: number;
}

export interface Bucket {
  readonly start: number;
  ordersOk: number;
  ordersFailed: number;
  reportsOk: number;
  reportsFailed: number;
  /** Requests failed because connectionTimeout passed. */
  poolTimeouts: number;
  /** Queries cancelled by statement_timeout. */
  statementTimeouts: number;
  /** Leak warnings logged (leakDetectionThreshold). */
  leakWarnings: number;
  /** Summed /orders latency (connection wait plus query; wait alone when it failed), in ms. */
  ordersLatencyMs: number;
  /** Longest /orders latency (wait plus query) that finished in this bucket. */
  ordersMaxLatencyMs: number;
}

interface Running {
  readonly endpoint: Endpoint;
  readonly pool: ConnectionPool;
  readonly lease: Lease;
  readonly waitedMs: number;
  /** When the query ends; Infinity for a leaked connection. */
  readonly endsAt: number;
  readonly cancelled: boolean;
  readonly leaked: boolean;
}

interface Waiting {
  readonly endpoint: Endpoint;
  readonly pool: ConnectionPool;
  readonly ticket: Ticket;
  readonly leaks: boolean;
}

export class ConnectionPoolSimulation {
  now = 0;
  readonly params: SimulationParams;
  readonly buckets: Bucket[] = [];
  /** The last pool timeout message, as HikariCP words it. */
  lastError: string | null = null;
  triggeredAt: number | null = null;
  private trigger: Trigger | null = null;
  private readonly main: ConnectionPool;
  private readonly reports: ConnectionPool | null;
  private running: Running[] = [];
  private waiting: Waiting[] = [];
  private ordersCredit = 0;
  private reportsCredit = 0;
  private ordersSeen = 0;

  constructor(params: SimulationParams = DEFAULT_PARAMS) {
    this.params = { ...params };
    this.main = new ConnectionPool({
      poolName: "app",
      maximumPoolSize: params.maximumPoolSize,
      connectionTimeout: params.connectionTimeout,
      leakDetectionThreshold: params.leakDetectionThreshold,
    });
    this.reports =
      params.reportPoolSize === null
        ? null
        : new ConnectionPool({
            poolName: "reports",
            maximumPoolSize: params.reportPoolSize,
            connectionTimeout: params.connectionTimeout,
            leakDetectionThreshold: params.leakDetectionThreshold,
          });
  }

  /** Starts a trigger now. */
  fire(trigger: Trigger): void {
    this.triggeredAt ??= this.now;
    this.trigger = trigger;
    if (trigger === "slow-report")
      (this.params as { reportsQueryMs: number }).reportsQueryMs = SLOW_REPORT_QUERY_MS;
  }

  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end + 1e-9) {
      this.now += TICK_MS;
      this.tick();
    }
  }

  /** Every connection of both pools, in order. */
  connections(): ConnectionView[] {
    const views: ConnectionView[] = [];
    for (const [name, pool] of this.pools()) {
      const byConnection = new Map(
        this.running.filter((run) => run.pool === pool).map((run) => [run.lease.connection, run]),
      );
      for (let id = 0; id < pool.total; id += 1) {
        const run = byConnection.get(id);
        views.push({
          pool: name,
          id,
          holder: run?.endpoint ?? null,
          heldMs: run ? this.now - run.lease.borrowedAt : 0,
          leaked: run?.leaked ?? false,
          leakReported: run?.lease.leakReported ?? false,
        });
      }
    }
    return views;
  }

  /** Requests waiting for a connection, longest first. */
  waiters(): WaiterView[] {
    return this.waiting.map((wait) => ({
      pool: wait.pool === this.main ? "main" : "reports",
      endpoint: wait.endpoint,
      waitedMs: this.now - wait.ticket.askedAt,
    }));
  }

  /** Connections busy in the main pool. */
  get active(): number {
    return this.main.active;
  }

  /** Queries running in PostgreSQL now (leaked connections sit idle there). */
  get runningQueries(): number {
    return this.running.filter((run) => !run.leaked).length;
  }

  /**
   * "steady" while nobody on the main pool waits; "waiting" while /orders or /reports wait for a
   * connection; "timing-out" when a pool timeout happened in the last second.
   */
  phase(): Phase {
    const recent = this.totals(this.now - 1000, this.now + 1);
    if (recent.poolTimeouts > 0) return "timing-out";
    return this.waiting.some((wait) => wait.pool === this.main) ? "waiting" : "steady";
  }

  /** Totals over buckets whose start is in [from, to). */
  totals(from = 0, to = Number.POSITIVE_INFINITY): Omit<Bucket, "start"> {
    const sum: Omit<Bucket, "start"> = emptyBucket();
    for (const bucket of this.buckets) {
      if (bucket.start < from || bucket.start >= to) continue;
      for (const key of Object.keys(sum) as (keyof typeof sum)[])
        sum[key] =
          key === "ordersMaxLatencyMs" ? Math.max(sum[key], bucket[key]) : sum[key] + bucket[key];
    }
    return sum;
  }

  /** Mean /orders latency over [from, to), or -1 if none finished. */
  ordersMeanLatency(from: number, to: number): number {
    const sum = this.totals(from, to);
    if (sum.ordersOk + sum.ordersFailed === 0) return -1;
    return sum.ordersLatencyMs / (sum.ordersOk + sum.ordersFailed);
  }

  /** Share of finished requests of `endpoint` that succeeded in [from, to), or -1 if none. */
  successRate(endpoint: Endpoint, from: number, to: number): number {
    const sum = this.totals(from, to);
    const ok = endpoint === "orders" ? sum.ordersOk : sum.reportsOk;
    const failed = endpoint === "orders" ? sum.ordersFailed : sum.reportsFailed;
    return ok + failed === 0 ? -1 : ok / (ok + failed);
  }

  private pools(): ["main" | "reports", ConnectionPool][] {
    return this.reports
      ? [
          ["main", this.main],
          ["reports", this.reports],
        ]
      : [["main", this.main]];
  }

  private tick(): void {
    // Queries that ended give their connections back; waiters get them in arrival order.
    const ending = this.running.filter((run) => run.endsAt <= this.now + 1e-9);
    this.running = this.running.filter((run) => run.endsAt > this.now + 1e-9);
    for (const run of ending) {
      run.pool.release(run.lease, this.now);
      this.finish(run.endpoint, !run.cancelled, run.waitedMs);
      if (run.cancelled) this.bucket().statementTimeouts += 1;
    }
    for (const [, pool] of this.pools()) {
      const { timedOut, leaks } = pool.tick(this.now);
      this.bucket().leakWarnings += leaks.length;
      for (const ticket of timedOut) {
        this.bucket().poolTimeouts += 1;
        this.lastError = ticket.error;
        const endpoint = this.waiting.find((wait) => wait.ticket === ticket)?.endpoint ?? "orders";
        this.finish(endpoint, false, this.now - ticket.askedAt);
      }
    }
    this.startGranted();
    this.arrivals();
    this.startGranted();
  }

  private arrivals(): void {
    this.ordersCredit += (this.params.ordersPerSecond * TICK_MS) / 1000;
    this.reportsCredit += (this.params.reportsPerSecond * TICK_MS) / 1000;
    const orders = Math.floor(this.ordersCredit + 1e-9);
    const reports = Math.floor(this.reportsCredit + 1e-9);
    this.ordersCredit -= orders;
    this.reportsCredit -= reports;
    for (let i = 0; i < reports; i += 1) this.ask("reports", false);
    for (let i = 0; i < orders; i += 1) {
      this.ordersSeen += 1;
      this.ask("orders", this.trigger === "leak" && this.ordersSeen % LEAK_EVERY === 0);
    }
  }

  private ask(endpoint: Endpoint, leaks: boolean): void {
    const pool = endpoint === "reports" && this.reports ? this.reports : this.main;
    this.waiting.push({ endpoint, pool, ticket: pool.acquire(this.now, endpoint), leaks });
  }

  /** Starts the query of every request whose ticket was granted. */
  private startGranted(): void {
    const still: Waiting[] = [];
    for (const wait of this.waiting) {
      if (wait.ticket.status === "waiting") {
        still.push(wait);
        continue;
      }
      if (wait.ticket.status !== "granted" || !wait.ticket.lease) continue;
      const queryMs =
        wait.endpoint === "orders" ? this.params.ordersQueryMs : this.params.reportsQueryMs;
      const limit = this.params.statementTimeout;
      const cancelled = limit > 0 && queryMs > limit;
      this.running.push({
        endpoint: wait.endpoint,
        pool: wait.pool,
        lease: wait.ticket.lease,
        waitedMs: (wait.ticket.settledAt ?? this.now) - wait.ticket.askedAt,
        endsAt: wait.leaks
          ? Number.POSITIVE_INFINITY
          : (wait.ticket.settledAt ?? this.now) + (cancelled ? limit : queryMs),
        cancelled,
        leaked: wait.leaks,
      });
      // A leaking request still answers its caller; only the connection is lost.
      if (wait.leaks) this.finish(wait.endpoint, true, this.now - wait.ticket.askedAt);
    }
    this.waiting = still;
  }

  private finish(endpoint: Endpoint, ok: boolean, waitedMs: number): void {
    const bucket = this.bucket();
    if (endpoint === "orders") {
      if (ok) bucket.ordersOk += 1;
      else bucket.ordersFailed += 1;
      const latency = waitedMs + (ok ? this.params.ordersQueryMs : 0);
      bucket.ordersLatencyMs += latency;
      bucket.ordersMaxLatencyMs = Math.max(bucket.ordersMaxLatencyMs, latency);
    } else if (ok) bucket.reportsOk += 1;
    else bucket.reportsFailed += 1;
  }

  private bucket(): Bucket {
    const index = Math.max(0, Math.floor((this.now - 1e-9) / BUCKET_MS));
    while (this.buckets.length <= index)
      this.buckets.push({ start: this.buckets.length * BUCKET_MS, ...emptyBucket() });
    return this.buckets[index] as Bucket;
  }
}

function emptyBucket(): Omit<Bucket, "start"> {
  return {
    ordersOk: 0,
    ordersFailed: 0,
    reportsOk: 0,
    reportsFailed: 0,
    poolTimeouts: 0,
    statementTimeouts: 0,
    leakWarnings: 0,
    ordersLatencyMs: 0,
    ordersMaxLatencyMs: 0,
  };
}

/** The scenario the catalog thumbnail replays: the report query turns slow at 2 s. */
export const THUMBNAIL_SCENARIO = {
  params: DEFAULT_PARAMS,
  periodMs: 12_000,
  /** Shown when motion is reduced: reports hold all ten connections and /orders wait seconds. */
  stillAtMs: 9000,
  trigger: { atMs: 2000, kind: "slow-report" },
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  trigger: { atMs: number; kind: Trigger };
};

/** Replays a scenario from the start up to `ms`. */
export function replay(
  ms: number,
  params: SimulationParams = THUMBNAIL_SCENARIO.params,
  trigger: { atMs: number; kind: Trigger } = THUMBNAIL_SCENARIO.trigger,
): ConnectionPoolSimulation {
  const simulation = new ConnectionPoolSimulation(params);
  simulation.advance(Math.min(ms, trigger.atMs));
  if (ms < trigger.atMs) return simulation;
  simulation.fire(trigger.kind);
  simulation.advance(ms - simulation.now);
  return simulation;
}
