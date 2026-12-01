import {
  HealthChecker,
  RequestLimit,
  routableHosts,
  type HealthCheckConfig,
} from "@/snippets/cascading-failure/cluster";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a frontend with one shared thread pool serves two endpoints, /search (calls a backend
 *   of 4 replicas through a load balancer) and /profile (local only). The backend runs at 88% of
 *   its capacity (140 of 160 per second). Panic mode, max_requests and shedding are off.
 * - Event: the first replica dies. The other three run over capacity; their queues grow, health
 *   checks time out and pull them out of rotation one by one, and the one left in rotation takes
 *   all the load and crashes. Retries of timed-out calls keep the cluster crash-looping after the
 *   first replica is back.
 * - Notice: one dead replica takes the whole cluster down, and /profile, which never calls the
 *   backend, fails too because waiting /search calls hold the frontend's threads.
 */

/**
 * Cascading failure simulation: one frontend, one backend cluster behind a round-robin load
 * balancer. The load balancer's health checks, panic threshold and max_requests limit come from
 * the TypeScript example (cluster.ts), with the field names of the Envoy example.
 *
 * Model rules (one tick is 100 ms):
 * - Users send /search and /profile at steady rates. Each request needs a frontend thread; with
 *   none free it fails at once. /profile holds its thread for one tick and always succeeds.
 * - /search holds its thread until the backend answers or the last attempt fails. An attempt
 *   first takes a max_requests slot (none free: the request fails at once), then goes to the next
 *   routable replica in round-robin order (none: fails at once).
 * - A replica serves its queue first in, first out, capacityPerReplica attempts per second.
 *   An attempt still queued at per_try_timeout counts as failed for the caller but stays in the
 *   queue; the replica still serves it later (wasted work).
 * - A failed attempt (timeout, connection refused, 503) is retried on the next tick while
 *   num_retries allows.
 * - A replica whose queue passes CRASH_QUEUE crashes (out of memory). Its queued attempts fail,
 *   connections to it are refused, and it comes back empty after restartMs.
 * - With shedQueue set, a replica answers 503 at once instead of queueing past shedQueue.
 * - Every health check interval the load balancer checks each replica. The check waits behind
 *   the replica's queue, so it fails when the queue wait passes the check timeout or the replica
 *   is down.
 */

export const TICK_MS = 100;
/** A replica runs out of memory past this many queued attempts. */
export const CRASH_QUEUE = 120;
/** Width of a chart bucket. */
export const BUCKET_MS = 500;

export interface SimulationParams {
  readonly replicas: number;
  /** Attempts one replica serves per second. */
  readonly capacityPerReplica: number;
  readonly searchPerSecond: number;
  readonly profilePerSecond: number;
  /** Frontend worker threads, shared by both endpoints. */
  readonly threads: number;
  /** Envoy route retry_policy.per_try_timeout. */
  readonly perTryTimeoutMs: number;
  /** Envoy route retry_policy.num_retries. */
  readonly numRetries: number;
  /** Envoy circuit_breakers.thresholds.max_requests (Envoy default 1024). */
  readonly maxRequests: number;
  /** Envoy common_lb_config.healthy_panic_threshold, percent; 0 turns panic mode off. */
  readonly healthyPanicThreshold: number;
  /** Envoy health_checks. */
  readonly healthCheck: HealthCheckConfig;
  /** Queue length at which a replica answers 503 instead of queueing; null means never. */
  readonly shedQueue: number | null;
  /** How long a crashed replica stays down. */
  readonly restartMs: number;
}

/** The Envoy field each parameter maps to, for labels. */
export const CONFIG_NAMES = {
  perTryTimeoutMs: "per_try_timeout",
  numRetries: "num_retries",
  maxRequests: "max_requests",
  healthyPanicThreshold: "healthy_panic_threshold",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

export const DEFAULT_PARAMS: SimulationParams = {
  replicas: 4,
  capacityPerReplica: 40,
  searchPerSecond: 140,
  profilePerSecond: 50,
  threads: 130,
  perTryTimeoutMs: 1000,
  numRetries: 1,
  maxRequests: 1024,
  healthyPanicThreshold: 0,
  healthCheck: { timeoutMs: 500, intervalMs: 500, unhealthyThreshold: 2, healthyThreshold: 2 },
  shedQueue: null,
  restartMs: 8000,
};

/** The Envoy example's guards: panic mode at Envoy's default 50% and max_requests 40. */
export const PROTECTED_PARAMS: SimulationParams = {
  ...DEFAULT_PARAMS,
  healthyPanicThreshold: 50,
  maxRequests: 40,
};

export type ReplicaState = "healthy" | "unhealthy" | "down";

export interface ReplicaView {
  readonly id: number;
  /** "down": crashed; "unhealthy": alive but failed its health checks; else "healthy". */
  readonly state: ReplicaState;
  /** Whether the load balancer may send it new attempts now. */
  readonly inRotation: boolean;
  readonly queue: number;
  /** Queue wait a new attempt would see, in ms. */
  readonly waitMs: number;
}

export interface Bucket {
  readonly start: number;
  searchOk: number;
  searchFailed: number;
  profileOk: number;
  profileFailed: number;
  /** Requests turned away because no frontend thread was free. */
  poolRejected: number;
  /** Attempts failed at once by max_requests. */
  overflow: number;
  /** Attempts sent to replicas, retries included. */
  attempts: number;
  retries: number;
  /** Attempts served while their caller still waited (goodput). */
  served: number;
  /** Attempts served after their caller had given up. */
  wasted: number;
  shed: number;
  crashes: number;
}

export type Phase = "steady" | "contained" | "spreading" | "collapsed";

interface SearchRequest {
  attempts: number;
}

interface Attempt {
  readonly request: SearchRequest;
  readonly replica: number;
  readonly deadline: number;
  done: boolean;
}

interface Replica {
  readonly id: number;
  readonly checker: HealthChecker;
  downUntil: number;
  queue: Attempt[];
  credit: number;
}

export class CascadingFailureSimulation {
  now = 0;
  readonly params: SimulationParams;
  readonly buckets: Bucket[] = [];
  /** Busy frontend threads. */
  busyThreads = 0;
  /** When the trigger (the first replica death) happened, or null. */
  triggeredAt: number | null = null;
  private readonly replicas: Replica[];
  private readonly limit: RequestLimit;
  private cursor = 0;
  private searchCredit = 0;
  private profileCredit = 0;
  private profileHolding = 0;
  /** Attempts whose failure the caller sees on the next tick. */
  private failingNextTick: Attempt[] = [];
  /** Requests whose next attempt starts on the next tick. */
  private retryNextTick: SearchRequest[] = [];
  /** When each replica's next health check runs. */
  private readonly nextCheckAt: number[];

  constructor(params: SimulationParams = DEFAULT_PARAMS) {
    this.params = { ...params, healthCheck: { ...params.healthCheck } };
    this.replicas = Array.from({ length: params.replicas }, (_, id) => ({
      id,
      checker: new HealthChecker(params.healthCheck),
      downUntil: Number.NEGATIVE_INFINITY,
      queue: [],
      credit: 0,
    }));
    this.limit = new RequestLimit(params.maxRequests);
    // Checks are spread evenly over one interval (replica i at (i + 1)/replicas of it): a fixed
    // stand-in for Envoy's initial_jitter, which delays only the first check by a random time.
    this.nextCheckAt = this.replicas.map(
      (_, id) => ((id + 1) * params.healthCheck.intervalMs) / params.replicas,
    );
  }

  /** Kills replica `id` now (the trigger: a process death, a query of death, a bad host). */
  killReplica(id: number): void {
    this.triggeredAt ??= this.now;
    this.crash(this.replicas[id] as Replica);
  }

  /** Changes the user load during a run. */
  setLoad(change: Partial<Pick<SimulationParams, "searchPerSecond" | "profilePerSecond">>): void {
    Object.assign(this.params, change);
  }

  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end + 1e-9) {
      this.now += TICK_MS;
      this.tick();
    }
  }

  replicaViews(): ReplicaView[] {
    const routable = new Set(this.routable());
    return this.replicas.map((replica) => {
      const down = this.isDown(replica);
      return {
        id: replica.id,
        state: down ? "down" : replica.checker.healthy ? "healthy" : "unhealthy",
        inRotation: routable.has(replica.id),
        queue: replica.queue.length,
        waitMs: this.waitMs(replica),
      };
    });
  }

  /** Attempts in flight to the backend (what max_requests counts). */
  get backendInFlight(): number {
    return this.limit.active;
  }

  /**
   * "steady" before the trigger. After it: "collapsed" when no replica can serve or no frontend
   * thread is free, "contained" while at most one replica is down or unhealthy, otherwise
   * "spreading".
   */
  phase(): Phase {
    if (this.triggeredAt === null) return "steady";
    const views = this.replicaViews();
    const serving = views.filter((view) => view.state !== "down" && view.inRotation);
    if (serving.length === 0 || this.busyThreads >= this.params.threads) return "collapsed";
    const out = views.filter((view) => view.state !== "healthy").length;
    return out <= 1 ? "contained" : "spreading";
  }

  /** Totals over buckets whose start is in [from, to). */
  totals(from = 0, to = Number.POSITIVE_INFINITY): Omit<Bucket, "start"> {
    const sum: Omit<Bucket, "start"> = {
      searchOk: 0,
      searchFailed: 0,
      profileOk: 0,
      profileFailed: 0,
      poolRejected: 0,
      overflow: 0,
      attempts: 0,
      retries: 0,
      served: 0,
      wasted: 0,
      shed: 0,
      crashes: 0,
    };
    for (const bucket of this.buckets) {
      if (bucket.start < from || bucket.start >= to) continue;
      for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += bucket[key];
    }
    return sum;
  }

  /** Share of finished requests of `endpoint` that succeeded in [from, to), or -1 if none. */
  successRate(endpoint: "search" | "profile", from: number, to: number): number {
    const sum = this.totals(from, to);
    const ok = endpoint === "search" ? sum.searchOk : sum.profileOk;
    const failed = endpoint === "search" ? sum.searchFailed : sum.profileFailed;
    return ok + failed === 0 ? -1 : ok / (ok + failed);
  }

  private tick(): void {
    this.bucket();
    // Threads held by /profile for one tick come back.
    this.busyThreads -= this.profileHolding;
    this.profileHolding = 0;
    this.restartReplicas();
    this.runHealthChecks();
    this.expireAttempts();
    const failing = this.failingNextTick;
    this.failingNextTick = [];
    for (const attempt of failing) this.onAttemptFailed(attempt);
    const retrying = this.retryNextTick;
    this.retryNextTick = [];
    for (const request of retrying) this.startAttempt(request);
    this.arrivals();
    this.serve();
  }

  private bucket(): Bucket {
    const index = Math.max(0, Math.floor((this.now - 1e-9) / BUCKET_MS));
    while (this.buckets.length <= index)
      this.buckets.push({
        start: this.buckets.length * BUCKET_MS,
        searchOk: 0,
        searchFailed: 0,
        profileOk: 0,
        profileFailed: 0,
        poolRejected: 0,
        overflow: 0,
        attempts: 0,
        retries: 0,
        served: 0,
        wasted: 0,
        shed: 0,
        crashes: 0,
      });
    return this.buckets[index] as Bucket;
  }

  private isDown(replica: Replica): boolean {
    return this.now < replica.downUntil;
  }

  private waitMs(replica: Replica): number {
    return (replica.queue.length * 1000) / this.params.capacityPerReplica;
  }

  private routable(): number[] {
    return routableHosts(
      this.replicas.map((replica) => replica.checker.healthy),
      this.params.healthyPanicThreshold,
    );
  }

  private restartReplicas(): void {
    for (const replica of this.replicas)
      if (replica.downUntil !== Number.NEGATIVE_INFINITY && !this.isDown(replica)) {
        replica.downUntil = Number.NEGATIVE_INFINITY;
        replica.credit = 0;
      }
  }

  private runHealthChecks(): void {
    for (const replica of this.replicas) {
      const due = this.nextCheckAt[replica.id] as number;
      if (this.now + 1e-9 < due) continue;
      this.nextCheckAt[replica.id] = due + this.params.healthCheck.intervalMs;
      replica.checker.record(this.isDown(replica) ? null : this.waitMs(replica));
    }
  }

  private arrivals(): void {
    this.profileCredit += (this.params.profilePerSecond * TICK_MS) / 1000;
    this.searchCredit += (this.params.searchPerSecond * TICK_MS) / 1000;
    const profiles = Math.floor(this.profileCredit + 1e-9);
    const searches = Math.floor(this.searchCredit + 1e-9);
    this.profileCredit -= profiles;
    this.searchCredit -= searches;
    // Both endpoints arrive spread over the tick, so they reach the thread pool interleaved.
    const order = [
      ...Array.from({ length: profiles }, (_, i) => ({ at: (i + 0.5) / profiles, search: false })),
      ...Array.from({ length: searches }, (_, i) => ({ at: (i + 0.5) / searches, search: true })),
    ].sort((left, right) => left.at - right.at || Number(left.search) - Number(right.search));
    for (const arrival of order) {
      const bucket = this.bucket();
      if (this.busyThreads >= this.params.threads) {
        bucket.poolRejected += 1;
        if (arrival.search) bucket.searchFailed += 1;
        else bucket.profileFailed += 1;
        continue;
      }
      this.busyThreads += 1;
      if (arrival.search) {
        this.startAttempt({ attempts: 0 });
      } else {
        this.profileHolding += 1;
        bucket.profileOk += 1;
      }
    }
  }

  private startAttempt(request: SearchRequest): void {
    request.attempts += 1;
    if (request.attempts > 1) this.bucket().retries += 1;
    if (!this.limit.tryAcquire()) {
      this.bucket().overflow += 1;
      this.finish(false);
      return;
    }
    const routable = this.routable();
    if (routable.length === 0) {
      this.limit.release();
      this.finish(false);
      return;
    }
    const replica = this.replicas[routable[this.cursor % routable.length] as number] as Replica;
    this.cursor += 1;
    this.bucket().attempts += 1;
    const attempt: Attempt = {
      request,
      replica: replica.id,
      deadline: this.now + this.params.perTryTimeoutMs,
      done: false,
    };
    if (this.isDown(replica)) {
      this.failingNextTick.push(attempt);
      return;
    }
    if (this.params.shedQueue !== null && replica.queue.length >= this.params.shedQueue) {
      this.bucket().shed += 1;
      this.failingNextTick.push(attempt);
      return;
    }
    replica.queue.push(attempt);
    if (replica.queue.length > CRASH_QUEUE) this.crash(replica);
  }

  private crash(replica: Replica): void {
    if (this.isDown(replica)) return;
    this.bucket().crashes += 1;
    replica.downUntil = this.now + this.params.restartMs;
    for (const attempt of replica.queue) if (!attempt.done) this.failingNextTick.push(attempt);
    replica.queue = [];
  }

  private expireAttempts(): void {
    for (const replica of this.replicas)
      for (const attempt of replica.queue)
        if (!attempt.done && attempt.deadline <= this.now + 1e-9) this.onAttemptFailed(attempt);
  }

  private onAttemptFailed(attempt: Attempt): void {
    if (attempt.done) return;
    attempt.done = true;
    this.limit.release();
    if (attempt.request.attempts <= this.params.numRetries) {
      this.retryNextTick.push(attempt.request);
      return;
    }
    this.finish(false);
  }

  private serve(): void {
    for (const replica of this.replicas) {
      if (this.isDown(replica)) continue;
      replica.credit = Math.min(
        replica.credit + (this.params.capacityPerReplica * TICK_MS) / 1000,
        (this.params.capacityPerReplica * TICK_MS) / 1000 + 1,
      );
      while (replica.credit >= 1 - 1e-9 && replica.queue.length > 0) {
        replica.credit -= 1;
        const attempt = replica.queue.shift() as Attempt;
        if (attempt.done) {
          this.bucket().wasted += 1;
          continue;
        }
        attempt.done = true;
        this.limit.release();
        this.bucket().served += 1;
        this.finish(true);
      }
      if (replica.queue.length === 0) replica.credit = Math.min(replica.credit, 1);
    }
  }

  /** A /search request ends and gives its thread back. */
  private finish(ok: boolean): void {
    this.busyThreads -= 1;
    if (ok) this.bucket().searchOk += 1;
    else this.bucket().searchFailed += 1;
  }
}

/** The scenario the catalog thumbnail replays: the first replica dies and the cluster follows. */
export const THUMBNAIL_SCENARIO = {
  params: DEFAULT_PARAMS,
  periodMs: 16_000,
  /**
   * Shown when motion is reduced: the first replica is back but not yet healthy, two more are out
   * of rotation, the last one's queue nears the crash point, and /profile requests fail.
   */
  stillAtMs: 10_000,
  trigger: { atMs: 2_000, replica: 0 },
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  trigger: { atMs: number; replica: number };
};

/** Replays a scenario from the start up to `ms`. */
export function replay(
  ms: number,
  params: SimulationParams = THUMBNAIL_SCENARIO.params,
  trigger: { atMs: number; replica: number } = THUMBNAIL_SCENARIO.trigger,
): CascadingFailureSimulation {
  const simulation = new CascadingFailureSimulation(params);
  simulation.advance(Math.min(ms, trigger.atMs));
  if (ms < trigger.atMs) return simulation;
  simulation.killReplica(trigger.replica);
  simulation.advance(ms - simulation.now);
  return simulation;
}
