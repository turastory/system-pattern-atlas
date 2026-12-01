import {
  canRetry,
  Codel,
  type CodelOptions,
  type RetryBudgetOptions,
} from "@/snippets/metastable-failure/overload";
import { createRng } from "@/shared/sim/rng";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a web app sends 280 queries/s to a database that serves 300/s. Each query times out
 *   after 1 s and is retried once. Everything succeeds (vulnerable, but healthy).
 * - Event: the database stops for 2 s (the trigger). When it comes back, the load is 280/s again.
 * - Notice: goodput stays near zero after the trigger is gone, because timeouts and retries keep
 *   430 to 700/s arriving (1 s window). Only when the load is cut below 150/s for a few seconds
 *   does the loop break; then the same 280/s is served fine again.
 */

/**
 * Metastable failure simulation after the two examples of Bronson et al. (HotOS 2021): a web
 * application in front of one database, with one of two sustaining effects.
 * - "retry": every user request sends a query; a query that has no answer after per_try_timeout
 *   is retried, up to num_retries times.
 * - "cache": the application reads a cache first and queries the database on a miss. A
 *   look-aside cache is filled by the application, so only from answers that arrive in time; a
 *   read-through cache is filled by the cache itself, also from answers the caller gave up on.
 *
 * Model rules (one tick is 100 ms):
 * - The database serves its queue first in, first out, capacityPerSecond queries per second.
 *   A query whose caller already timed out is still served (wasted work). With QUEUE_LIMIT
 *   queries waiting, a new query is refused at once.
 * - With codel set, the database runs folly's Codel on each query it takes off the queue and
 *   drops the ones Codel marks; a dropped query costs nothing and its caller sees an error at once.
 * - A failed query (timeout or error) is retried on the next tick while num_retries allows and,
 *   with retryBudget set, while Envoy's retry budget allows.
 * - Look-aside cache: cacheKeys equally likely keys. A share (1 - cacheHitRate) of requests can
 *   never hit (uncacheable); the rest hit when their key is cached.
 * - Triggers: the database's capacity, or the users' load, is multiplied by a factor for a while;
 *   or the cache is emptied.
 * - restart() empties the database queue; queries in it fail at once.
 */

export const TICK_MS = 100;
export const BUCKET_MS = 500;

/** The database refuses new queries while this many wait (2 s of work at 300/s). */
export const QUEUE_LIMIT = 600;

export type SustainingEffect = "retry" | "cache";
export const SUSTAINING_EFFECTS: readonly SustainingEffect[] = ["retry", "cache"];

export type CacheMode = "look-aside" | "read-through";
export const CACHE_MODES: readonly CacheMode[] = ["look-aside", "read-through"];

export interface SimulationParams {
  readonly sustainingEffect: SustainingEffect;
  /** User requests per second (the organic load). */
  readonly loadPerSecond: number;
  /** Queries the database serves per second. */
  readonly capacityPerSecond: number;
  /** Envoy route retry_policy.per_try_timeout. */
  readonly perTryTimeoutMs: number;
  /** Envoy route retry_policy.num_retries. */
  readonly numRetries: number;
  /** Envoy circuit_breakers.thresholds.retry_budget; null means no budget. */
  readonly retryBudget: RetryBudgetOptions | null;
  /** folly Codel on the database queue; null means plain FIFO. */
  readonly codel: CodelOptions | null;
  /** Who fills the cache (cache effect only). */
  readonly cacheMode: CacheMode;
  /** Share of requests the cache could answer when full. */
  readonly cacheHitRate: number;
  readonly cacheKeys: number;
}

/** The config name each parameter maps to, for labels. */
export const CONFIG_NAMES = {
  perTryTimeoutMs: "per_try_timeout",
  numRetries: "num_retries",
  retryBudget: "retry_budget",
  codel: "codel_target_delay / codel_interval",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

/** Bronson et al.'s retry example: database max 300 QPS, 1 s timeout, one retry, 280 QPS load. */
export const RETRY_PARAMS: SimulationParams = {
  sustainingEffect: "retry",
  loadPerSecond: 280,
  capacityPerSecond: 300,
  perTryTimeoutMs: 1000,
  numRetries: 1,
  retryBudget: null,
  codel: null,
  cacheMode: "look-aside",
  cacheHitRate: 0.9,
  cacheKeys: 1000,
};

/** Bronson et al.'s cache example: a 90% hit rate lets the 300 QPS database carry far more. */
export const CACHE_PARAMS: SimulationParams = {
  ...RETRY_PARAMS,
  sustainingEffect: "cache",
  loadPerSecond: 2000,
  numRetries: 0,
};

/** Codel scaled to this model's 100 ms tick (folly's defaults are 5 ms and 100 ms). */
export const SIM_CODEL: CodelOptions = { targetDelayMs: 100, intervalMs: 500 };

export interface Trigger {
  readonly kind: "capacity" | "load";
  readonly from: number;
  readonly until: number;
  readonly factor: number;
}

export interface Bucket {
  readonly start: number;
  /** User requests that arrived. */
  users: number;
  /** User requests answered in time (from the cache or the database): goodput. */
  succeeded: number;
  failed: number;
  cacheHits: number;
  /** Queries sent to the database, retries included. */
  queries: number;
  retries: number;
  /** Retries the budget refused. */
  budgetRefused: number;
  /** Queries served while their caller still waited. */
  served: number;
  /** Queries served after their caller had given up. */
  wasted: number;
  /** Queries Codel dropped. */
  dropped: number;
  /** Queries refused because the queue was full. */
  refused: number;
}

export type Phase = "stable" | "vulnerable" | "trigger" | "metastable" | "recovered";

interface UserRequest {
  readonly key: number | null;
  attempts: number;
}

interface Query {
  readonly request: UserRequest;
  readonly sentAt: number;
  readonly deadline: number;
  readonly isRetry: boolean;
  done: boolean;
}

export class MetastableFailureSimulation {
  now = 0;
  readonly params: SimulationParams;
  readonly buckets: Bucket[] = [];
  readonly triggers: Trigger[] = [];
  readonly cached = new Set<number>();
  private queue: Query[] = [];
  private head = 0;
  /** Queries in flight that a client still waits on, in send order. */
  private waiting: Query[] = [];
  private activeQueries = 0;
  private activeRetries = 0;
  private retryNextTick: UserRequest[] = [];
  private loadCredit = 0;
  private capacityCredit = 0;
  private codel: Codel | null;
  private readonly random: () => number;

  constructor(params: SimulationParams = RETRY_PARAMS, seed = 1) {
    this.params = { ...params };
    this.random = createRng(seed);
    this.codel = params.codel ? new Codel(params.codel, 0) : null;
    if (params.sustainingEffect === "cache")
      for (let key = 0; key < params.cacheKeys; key += 1) this.cached.add(key);
  }

  /** What an operator can change during a run. */
  update(
    change: Partial<
      Pick<SimulationParams, "loadPerSecond" | "numRetries" | "retryBudget" | "codel" | "cacheMode">
    >,
  ): void {
    if (change.codel !== undefined && change.codel !== this.params.codel)
      this.codel = change.codel ? new Codel(change.codel, this.now) : null;
    Object.assign(this.params, change);
  }

  /** Multiplies capacity or load by `factor` for `durationMs`, starting now. */
  startTrigger(kind: Trigger["kind"], factor: number, durationMs: number): void {
    this.triggers.push({ kind, from: this.now, until: this.now + durationMs, factor });
  }

  /** Empties the look-aside cache (a cache restart): a trigger that ends at once. */
  flushCache(): void {
    this.cached.clear();
    this.triggers.push({ kind: "capacity", from: this.now, until: this.now, factor: 1 });
  }

  /** Restarts the database: its queue is lost and every query in it fails at once. */
  restart(): void {
    const lost = this.queue.slice(this.head);
    this.queue = [];
    this.head = 0;
    for (const query of lost) this.fail(query);
  }

  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end + 1e-9) {
      this.now += TICK_MS;
      this.tick();
    }
  }

  factorAt(kind: Trigger["kind"], ms: number): number {
    const trigger = this.triggers.findLast(
      (item) => item.kind === kind && ms >= item.from && ms < item.until,
    );
    return trigger ? trigger.factor : 1;
  }

  /** Organic load now, trigger included. */
  get organicLoad(): number {
    return this.params.loadPerSecond * this.factorAt("load", this.now);
  }

  get capacityNow(): number {
    return this.params.capacityPerSecond * this.factorAt("capacity", this.now);
  }

  get queueLength(): number {
    return this.queue.length - this.head;
  }

  /** How long the query at the head of the queue has waited, in ms. */
  get headDelayMs(): number {
    const query = this.queue[this.head];
    return query ? this.now - query.sentAt : 0;
  }

  get cacheFill(): number {
    return this.cached.size / this.params.cacheKeys;
  }

  get codelOverloaded(): boolean {
    return this.codel?.overloadedNow ?? false;
  }

  /**
   * The load below which a trigger cannot leave the system stuck, by Bronson et al.'s
   * reasoning: the database must carry the worst-case amplified load. Retry: capacity divided by
   * the attempts per request. Look-aside cache: the database alone, with an empty cache.
   */
  hiddenCapacity(): number {
    return this.params.sustainingEffect === "retry"
      ? this.params.capacityPerSecond / (1 + this.params.numRetries)
      : this.params.capacityPerSecond;
  }

  /**
   * "trigger" while a trigger lasts. After one: "metastable" while fewer than 95% of the user
   * requests finished in the last second succeed, otherwise "recovered". Before any trigger:
   * "stable" below hiddenCapacity(), otherwise "vulnerable".
   */
  phase(): Phase {
    const last = this.triggers.at(-1);
    if (!last) return this.params.loadPerSecond < this.hiddenCapacity() ? "stable" : "vulnerable";
    if (this.now < last.until) return "trigger";
    const rate = this.successRate(1000);
    return rate >= 0 && rate < 0.95 ? "metastable" : "recovered";
  }

  /** Totals over buckets whose start is in [from, to). */
  totals(from = 0, to = Number.POSITIVE_INFINITY): Omit<Bucket, "start"> {
    const sum: Omit<Bucket, "start"> = {
      users: 0,
      succeeded: 0,
      failed: 0,
      cacheHits: 0,
      queries: 0,
      retries: 0,
      budgetRefused: 0,
      served: 0,
      wasted: 0,
      dropped: 0,
      refused: 0,
    };
    for (const bucket of this.buckets) {
      if (bucket.start < from || bucket.start >= to) continue;
      for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += bucket[key];
    }
    return sum;
  }

  /** Share of finished user requests that succeeded over the last `windowMs`, or -1. */
  successRate(windowMs: number): number {
    const end = Math.floor(this.now / BUCKET_MS) * BUCKET_MS;
    const sum = this.totals(end - windowMs, end);
    const done = sum.succeeded + sum.failed;
    return done === 0 ? -1 : sum.succeeded / done;
  }

  /** Per-second rates over the last `windowMs` of whole buckets. */
  rates(windowMs = 1000): { goodput: number; queries: number; served: number; wasted: number } {
    const end = Math.floor(this.now / BUCKET_MS) * BUCKET_MS;
    const sum = this.totals(end - windowMs, end);
    const perSecond = 1000 / windowMs;
    return {
      goodput: sum.succeeded * perSecond,
      queries: sum.queries * perSecond,
      served: sum.served * perSecond,
      wasted: sum.wasted * perSecond,
    };
  }

  private tick(): void {
    this.bucket();
    this.expire();
    const retrying = this.retryNextTick;
    this.retryNextTick = [];
    for (const request of retrying) this.send(request);
    this.arrivals();
    this.serve();
  }

  private bucket(): Bucket {
    const index = Math.max(0, Math.floor((this.now - 1e-9) / BUCKET_MS));
    while (this.buckets.length <= index)
      this.buckets.push({
        start: this.buckets.length * BUCKET_MS,
        users: 0,
        succeeded: 0,
        failed: 0,
        cacheHits: 0,
        queries: 0,
        retries: 0,
        budgetRefused: 0,
        served: 0,
        wasted: 0,
        dropped: 0,
        refused: 0,
      });
    return this.buckets[index] as Bucket;
  }

  private arrivals(): void {
    this.loadCredit += (this.organicLoad * TICK_MS) / 1000;
    const isCache = this.params.sustainingEffect === "cache";
    while (this.loadCredit >= 1 - 1e-9) {
      this.loadCredit -= 1;
      const bucket = this.bucket();
      bucket.users += 1;
      let key: number | null = null;
      if (isCache && this.random() < this.params.cacheHitRate) {
        key = Math.floor(this.random() * this.params.cacheKeys);
        if (this.cached.has(key)) {
          bucket.cacheHits += 1;
          bucket.succeeded += 1;
          continue;
        }
      }
      this.send({ key, attempts: 0 });
    }
  }

  private send(request: UserRequest): void {
    request.attempts += 1;
    const isRetry = request.attempts > 1;
    const query: Query = {
      request,
      sentAt: this.now,
      deadline: this.now + this.params.perTryTimeoutMs,
      isRetry,
      done: false,
    };
    const bucket = this.bucket();
    bucket.queries += 1;
    if (isRetry) {
      bucket.retries += 1;
      this.activeRetries += 1;
    }
    this.activeQueries += 1;
    if (this.queueLength >= QUEUE_LIMIT) {
      bucket.refused += 1;
      this.fail(query);
      return;
    }
    this.queue.push(query);
    this.waiting.push(query);
  }

  /** The caller stops waiting for `query`. */
  private release(query: Query): void {
    query.done = true;
    this.activeQueries -= 1;
    if (query.isRetry) this.activeRetries -= 1;
  }

  private fail(query: Query): void {
    if (query.done) return;
    this.release(query);
    const { request } = query;
    const budget = this.params.retryBudget;
    if (request.attempts <= this.params.numRetries) {
      if (!budget || canRetry(budget, this.activeQueries, this.activeRetries)) {
        this.retryNextTick.push(request);
        return;
      }
      this.bucket().budgetRefused += 1;
    }
    this.bucket().failed += 1;
  }

  private expire(): void {
    let kept = 0;
    for (const query of this.waiting) {
      if (query.done) continue;
      if (query.deadline <= this.now + 1e-9) this.fail(query);
      else this.waiting[kept++] = query;
    }
    this.waiting.length = kept;
  }

  private serve(): void {
    const perTick = (this.capacityNow * TICK_MS) / 1000;
    this.capacityCredit = Math.min(this.capacityCredit + perTick, perTick + 1);
    while (this.capacityCredit >= 1 - 1e-9 && this.head < this.queue.length) {
      const query = this.queue[this.head] as Query;
      this.head += 1;
      if (this.codel?.shouldDrop(this.now - query.sentAt, this.now)) {
        this.bucket().dropped += 1;
        this.fail(query);
        continue;
      }
      this.capacityCredit -= 1;
      const { key } = query.request;
      if (query.done) {
        this.bucket().wasted += 1;
        if (key !== null && this.params.cacheMode === "read-through") this.cached.add(key);
        continue;
      }
      this.release(query);
      this.bucket().served += 1;
      this.bucket().succeeded += 1;
      if (key !== null) this.cached.add(key);
    }
    if (this.head > 4096) {
      this.queue.splice(0, this.head);
      this.head = 0;
    }
    if (this.head >= this.queue.length) this.capacityCredit = Math.min(this.capacityCredit, 1);
  }
}

/** The scenario the catalog thumbnail replays. */
export const THUMBNAIL_SCENARIO = {
  params: RETRY_PARAMS,
  periodMs: 20_000,
  /** Shown when motion is reduced: the trigger is over, the load is back, goodput is still ~0. */
  stillAtMs: 8_000,
  trigger: { atMs: 2_000, kind: "capacity", factor: 0, durationMs: 2_000 },
  /** The operator cuts the load below the hidden capacity, then restores it. */
  shed: { atMs: 10_000, loadPerSecond: 100, untilMs: 14_000 },
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  trigger: { atMs: number; kind: Trigger["kind"]; factor: number; durationMs: number };
  shed: { atMs: number; loadPerSecond: number; untilMs: number };
};

/** Replays the thumbnail scenario from the start up to `ms`. */
export function replayThumbnail(ms: number): MetastableFailureSimulation {
  const { params, trigger, shed } = THUMBNAIL_SCENARIO;
  const simulation = new MetastableFailureSimulation(params);
  const steps: { at: number; run: () => void }[] = [
    {
      at: trigger.atMs,
      run: () => simulation.startTrigger(trigger.kind, trigger.factor, trigger.durationMs),
    },
    { at: shed.atMs, run: () => simulation.update({ loadPerSecond: shed.loadPerSecond }) },
    { at: shed.untilMs, run: () => simulation.update({ loadPerSecond: params.loadPerSecond }) },
  ];
  for (const step of steps) {
    if (ms < step.at) break;
    simulation.advance(step.at - simulation.now);
    step.run();
  }
  simulation.advance(ms - simulation.now);
  return simulation;
}
