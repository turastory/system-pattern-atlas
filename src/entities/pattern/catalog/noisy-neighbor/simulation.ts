import { FairQueueSet, type QueuingConfig } from "@/snippets/noisy-neighbor/fairQueue";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: eight tenants share one server that runs 4 requests at once (100 ms each, 40 per
 *   second). Each tenant sends 3 per second, so the server is 60% busy. Waiting requests share
 *   one queue (queues=1, handSize=1, queueLengthLimit=50).
 * - Event: at 2 s tenant-a jumps to 60 per second.
 * - Notice: the shared queue fills with tenant-a's requests, so quiet tenants get mostly 429s
 *   and the requests that get in wait over a second. Arrivals are evenly spaced, so some quiet
 *   tenants always hit the full queue and get only 429s (an artifact of the model). With queues=8, handSize=2 (the config example) only tenant-a
 *   waits; the others keep their 100 ms.
 */

/**
 * Noisy neighbor simulation: tenants share one server's seats through the queue set of the
 * TypeScript example (fairQueue.ts), with the queuing names of Kubernetes API Priority and
 * Fairness (PriorityLevelConfiguration spec.limited.limitResponse.queuing).
 *
 * Model rules (one tick is 10 ms):
 * - Each tenant sends requests at a steady rate, spread evenly. Tenant i's first request comes
 *   at i ms into each second's share, so arrivals interleave.
 * - Every request needs one seat for serviceMs. With a free seat it starts at once; otherwise it
 *   waits in the shortest queue of its tenant's hand, or is rejected (429) when every seat is
 *   taken and that queue holds queueLengthLimit requests.
 * - A freed seat goes to the next non-empty queue in turn (round robin; Kubernetes picks the
 *   queue with the earliest virtual finish time).
 * - With noisyLimitPerSecond, a token bucket of one request lets the noisy tenant through at
 *   that rate; its other requests get 429 before reaching a queue.
 */

export const TICK_MS = 10;
/** Width of a chart bucket. */
export const BUCKET_MS = 500;

export const TENANTS = [
  "tenant-a",
  "tenant-b",
  "tenant-c",
  "tenant-d",
  "tenant-e",
  "tenant-f",
  "tenant-g",
  "tenant-h",
] as const;
export type Tenant = (typeof TENANTS)[number];
/** The tenant that turns noisy. */
export const NOISY: Tenant = "tenant-a";

export interface SimulationParams {
  /** Kubernetes `queues` (default 64). */
  readonly queues: number;
  /** Kubernetes `handSize` (default 8). */
  readonly handSize: number;
  /** Kubernetes `queueLengthLimit` (default 50). */
  readonly queueLengthLimit: number;
  /** Requests the server runs at once (seats). */
  readonly concurrencyLimit: number;
  readonly serviceMs: number;
  /** Requests per second from each quiet tenant. */
  readonly perTenantPerSecond: number;
  /** Requests per second from the noisy tenant after the trigger. */
  readonly noisyPerSecond: number;
  /**
   * A per-tenant rate limit in front of the queues, applied to the noisy tenant: requests over
   * this many a second get 429 before they reach a queue. Unset means no limit.
   */
  readonly noisyLimitPerSecond?: number;
}

/** The Kubernetes field each parameter maps to, for labels. */
export const CONFIG_NAMES = {
  queues: "queues",
  handSize: "handSize",
  queueLengthLimit: "queueLengthLimit",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

/** One shared queue: Kubernetes says queues=1 effectively disables fair queuing. */
export const DEFAULT_PARAMS: SimulationParams = {
  queues: 1,
  handSize: 1,
  queueLengthLimit: 50,
  concurrencyLimit: 4,
  serviceMs: 100,
  perTenantPerSecond: 3,
  noisyPerSecond: 60,
};

/** The queuing in the config example (flowcontrol.yaml). */
export const PROTECTED_PARAMS: SimulationParams = { ...DEFAULT_PARAMS, queues: 8, handSize: 2 };

export type Phase = "steady" | "contained" | "spreading";

interface Request {
  readonly tenant: Tenant;
  readonly arrivedAt: number;
}

interface Running {
  readonly request: Request;
  readonly endsAt: number;
}

export interface TenantStats {
  ok: number;
  rejected: number;
  /** Summed latency (queue wait plus service) of finished requests, in ms. */
  latencyMs: number;
  maxLatencyMs: number;
}

export interface Bucket {
  readonly start: number;
  readonly tenants: Record<Tenant, TenantStats>;
}

export interface QueueView {
  readonly index: number;
  /** Waiting requests, oldest first. */
  readonly waiting: readonly { readonly tenant: Tenant; readonly waitedMs: number }[];
}

export class NoisyNeighborSimulation {
  now = 0;
  readonly params: SimulationParams;
  readonly buckets: Bucket[] = [];
  triggeredAt: number | null = null;
  private readonly set: FairQueueSet<Request>;
  private running: Running[] = [];
  private readonly credit = new Map<Tenant, number>();
  private limitCredit = 1;

  constructor(params: SimulationParams = DEFAULT_PARAMS) {
    this.params = { ...params };
    const config: QueuingConfig = {
      queues: params.queues,
      handSize: params.handSize,
      queueLengthLimit: params.queueLengthLimit,
      concurrencyLimit: params.concurrencyLimit,
    };
    this.set = new FairQueueSet(config);
    // Staggered starts, so that tenants do not all arrive in the same tick.
    TENANTS.forEach((tenant, i) => this.credit.set(tenant, i / TENANTS.length));
  }

  /** tenant-a turns noisy now. */
  fire(): void {
    this.triggeredAt ??= this.now;
  }

  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end + 1e-9) {
      this.now += TICK_MS;
      this.tick();
    }
  }

  /** Each tenant's hand of queues. */
  hands(): Record<Tenant, number[]> {
    return Object.fromEntries(
      TENANTS.map((tenant) => [tenant, this.set.hand(tenant).toSorted((a, b) => a - b)]),
    ) as Record<Tenant, number[]>;
  }

  queueViews(): QueueView[] {
    return this.set.queues.map((queue, index) => ({
      index,
      waiting: queue.map((request) => ({
        tenant: request.tenant,
        waitedMs: this.now - request.arrivedAt,
      })),
    }));
  }

  /** Tenants of the requests running now, one per busy seat. */
  seats(): Tenant[] {
    return this.running.map((run) => run.request.tenant);
  }

  /** Totals per tenant over buckets whose start is in [from, to). */
  totals(from = 0, to = Number.POSITIVE_INFINITY): Record<Tenant, TenantStats> {
    const sum = emptyTenants();
    for (const bucket of this.buckets) {
      if (bucket.start < from || bucket.start >= to) continue;
      for (const tenant of TENANTS) {
        const into = sum[tenant];
        const from = bucket.tenants[tenant];
        into.ok += from.ok;
        into.rejected += from.rejected;
        into.latencyMs += from.latencyMs;
        into.maxLatencyMs = Math.max(into.maxLatencyMs, from.maxLatencyMs);
      }
    }
    return sum;
  }

  /** Worst latency any quiet tenant saw in [from, to). */
  quietMaxLatency(from: number, to: number): number {
    const sum = this.totals(from, to);
    return Math.max(...TENANTS.filter((t) => t !== NOISY).map((t) => sum[t].maxLatencyMs));
  }

  /** 429s the quiet tenants got in [from, to). */
  quietRejected(from: number, to: number): number {
    const sum = this.totals(from, to);
    return TENANTS.filter((t) => t !== NOISY).reduce((total, t) => total + sum[t].rejected, 0);
  }

  /**
   * "steady" before the trigger. After it: "spreading" when a quiet tenant's request took over
   * three times the service time or got a 429 in the last second, else "contained".
   */
  phase(): Phase {
    if (this.triggeredAt === null) return "steady";
    const from = Math.max(this.triggeredAt, this.now - 1000);
    const hurt =
      this.quietMaxLatency(from, this.now + 1) > 3 * this.params.serviceMs ||
      this.quietRejected(from, this.now + 1) > 0;
    return hurt ? "spreading" : "contained";
  }

  private tick(): void {
    const limit = this.params.noisyLimitPerSecond;
    if (limit !== undefined)
      this.limitCredit = Math.min(1, this.limitCredit + (limit * TICK_MS) / 1000);
    const ended = this.running.filter((run) => run.endsAt <= this.now + 1e-9);
    this.running = this.running.filter((run) => run.endsAt > this.now + 1e-9);
    for (const run of ended) {
      this.record(run.request);
      for (const request of this.set.finish()) this.start(request);
    }
    for (const tenant of TENANTS) {
      const rate =
        tenant === NOISY && this.triggeredAt !== null
          ? this.params.noisyPerSecond
          : this.params.perTenantPerSecond;
      let credit = (this.credit.get(tenant) ?? 0) + (rate * TICK_MS) / 1000;
      while (credit >= 1 - 1e-9) {
        credit -= 1;
        this.arrive(tenant);
      }
      this.credit.set(tenant, credit);
    }
  }

  private arrive(tenant: Tenant): void {
    const request: Request = { tenant, arrivedAt: this.now };
    if (tenant === NOISY && this.params.noisyLimitPerSecond !== undefined) {
      if (this.limitCredit < 1 - 1e-9) {
        this.bucket().tenants[tenant].rejected += 1;
        return;
      }
      this.limitCredit -= 1;
    }
    const { admission } = this.set.admit(tenant, request);
    if (admission === "running") this.start(request);
    if (admission === "rejected") this.bucket().tenants[tenant].rejected += 1;
  }

  private start(request: Request): void {
    this.running.push({ request, endsAt: this.now + this.params.serviceMs });
  }

  private record(request: Request): void {
    const stats = this.bucket().tenants[request.tenant];
    const latency = this.now - request.arrivedAt;
    stats.ok += 1;
    stats.latencyMs += latency;
    stats.maxLatencyMs = Math.max(stats.maxLatencyMs, latency);
  }

  private bucket(): Bucket {
    const index = Math.max(0, Math.floor((this.now - 1e-9) / BUCKET_MS));
    while (this.buckets.length <= index)
      this.buckets.push({ start: this.buckets.length * BUCKET_MS, tenants: emptyTenants() });
    return this.buckets[index] as Bucket;
  }
}

function emptyTenants(): Record<Tenant, TenantStats> {
  return Object.fromEntries(
    TENANTS.map((tenant) => [tenant, { ok: 0, rejected: 0, latencyMs: 0, maxLatencyMs: 0 }]),
  ) as Record<Tenant, TenantStats>;
}

/** The scenario the catalog thumbnail replays: tenant-a turns noisy at 2 s. */
export const THUMBNAIL_SCENARIO = {
  params: DEFAULT_PARAMS,
  periodMs: 10_000,
  /** Shown when motion is reduced: the shared queue is full of tenant-a and quiet tenants wait. */
  stillAtMs: 6000,
  trigger: { atMs: 2000 },
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  trigger: { atMs: number };
};

/** Replays a scenario from the start up to `ms`. */
export function replay(
  ms: number,
  params: SimulationParams = THUMBNAIL_SCENARIO.params,
  trigger: { atMs: number } = THUMBNAIL_SCENARIO.trigger,
): NoisyNeighborSimulation {
  const simulation = new NoisyNeighborSimulation(params);
  simulation.advance(Math.min(ms, trigger.atMs));
  if (ms < trigger.atMs) return simulation;
  simulation.fire();
  simulation.advance(ms - simulation.now);
  return simulation;
}
