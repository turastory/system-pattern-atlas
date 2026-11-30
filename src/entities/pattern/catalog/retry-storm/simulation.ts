import { nextRetryDelayMs, RetryThrottle, type RetryPolicy } from "@/snippets/retry-storm/retry";
import { createRng } from "@/shared/sim/rng";

/**
 * Retry storm simulation. Users send requests at a steady rate into a chain of `layers`
 * services; the last layer calls a backend that can serve `capacityPerSecond` attempts.
 * Every retry decision goes through `nextRetryDelayMs` and `RetryThrottle` from the TypeScript
 * example, so the stage shows what that code does.
 *
 * Model rules (one tick is 100 ms):
 * - The backend serves its queue first in, first out, up to its capacity. When the queue
 *   already holds QUEUE_LIMIT attempts, a new attempt is rejected and the caller sees the
 *   failure on the next tick.
 * - The last layer gives each backend attempt ATTEMPT_TIMEOUT_MS. An attempt still waiting
 *   then counts as failed, but it stays in the queue and the backend still serves it later
 *   (wasted work: the backend does not know the caller gave up).
 * - Layers above wait for the layer below without timeouts of their own. A layer whose call
 *   fails retries it (the whole call, so the layers below retry again) until maxAttempts.
 * - Backoff off: a retry goes out on the next tick. Backoff on: full jitter with BACKOFF.
 * - Budget on: each retrying layer has one RetryThrottle (gRPC retryThrottling rules) for its
 *   downstream: a failed attempt takes a token, a successful one adds tokenRatio.
 */

export const TICK_MS = 100;
export const QUEUE_LIMIT = 200;
export const ATTEMPT_TIMEOUT_MS = 1000;
/** Backoff in the same shape as the gRPC service config example. */
export const BACKOFF = { initialBackoffMs: 100, maxBackoffMs: 1000, backoffMultiplier: 2 } as const;
/** retryThrottling from the gRPC service config example. */
export const BUDGET = { maxTokens: 10, tokenRatio: 0.1 } as const;
/** Width of a chart bucket. */
export const BUCKET_MS = 500;
/** Healthy buckets in a row (2 s) that count as recovered. */
export const RECOVERY_BUCKETS = 4;

export type RetryAt = "every" | "last";

export interface SimulationParams {
  /** Services between the users and the backend, 1 to 4. */
  readonly layers: number;
  /** Attempts per call at a retrying layer, the first one included. */
  readonly maxAttempts: number;
  /** Every layer retries, or only the last one (the one that calls the backend). */
  readonly retryAt: RetryAt;
  readonly backoff: boolean;
  readonly budget: boolean;
  readonly usersPerSecond: number;
  readonly capacityPerSecond: number;
}

export interface Bucket {
  readonly start: number;
  /** User requests started. */
  users: number;
  userSucceeded: number;
  userFailed: number;
  /** Attempts that arrived at the backend, rejected ones included. */
  offered: number;
  /** Attempts the backend served in time (goodput). */
  served: number;
  /** Attempts the backend served after their caller had given up. */
  wasted: number;
  rejected: number;
  /** Capacity summed over the bucket's ticks, in attempts. */
  capacity: number;
  /** Attempts sent on each hop: index 0 is users into layer 1, the last is into the backend. */
  hops: number[];
}

interface Call {
  readonly layer: number;
  readonly parent: Call | null;
  attempts: number;
}

interface BackendAttempt {
  readonly call: Call;
  readonly deadline: number;
  timedOut: boolean;
}

interface Scheduled {
  readonly at: number;
  readonly seq: number;
  readonly call: Call;
  /** "retry" starts the call's next attempt; "rejected" delivers a backend rejection. */
  readonly kind: "retry" | "rejected";
}

export interface Incident {
  readonly from: number;
  readonly until: number;
  /** Capacity during the incident as a share of normal, 0 = outage. */
  readonly capacityFactor: number;
}

export class RetryStormSimulation {
  now = 0;
  readonly buckets: Bucket[] = [];
  readonly incidents: Incident[] = [];
  /** Attempts each layer sent downstream: index 0 is layer 1. */
  readonly attemptsByLayer: number[];
  /** Retries each layer sent (attempts after the first). */
  readonly retriesByLayer: number[];
  /** Successful downstream attempts per layer. */
  readonly successesByLayer: number[];
  throttles: (RetryThrottle | null)[];
  /** The params in effect now; load, backoff and budget can change during a run. */
  readonly params: SimulationParams;
  private readonly queue: BackendAttempt[] = [];
  private queueHead = 0;
  private timeoutCursor = 0;
  private scheduled: Scheduled[] = [];
  private seq = 0;
  /** User requests sent and not finished yet. */
  usersWaiting = 0;
  private userCredit = 0;
  private capacityCredit = 0;
  private readonly random: () => number;

  constructor(params: SimulationParams, seed = 1) {
    this.params = { ...params };
    this.random = createRng(seed);
    this.attemptsByLayer = Array.from({ length: params.layers }, () => 0);
    this.retriesByLayer = Array.from({ length: params.layers }, () => 0);
    this.successesByLayer = Array.from({ length: params.layers }, () => 0);
    this.throttles = this.newThrottles();
  }

  private newThrottles(): (RetryThrottle | null)[] {
    return Array.from({ length: this.params.layers }, (_, index) =>
      this.params.budget && this.retries(index + 1) ? new RetryThrottle(BUDGET) : null,
    );
  }

  /**
   * Changes what an operator can change during an incident. Turning the budget on starts
   * every retrying layer with a full bucket.
   */
  update(change: Partial<Pick<SimulationParams, "usersPerSecond" | "backoff" | "budget">>): void {
    const budgetChanged = change.budget !== undefined && change.budget !== this.params.budget;
    Object.assign(this.params, change);
    if (budgetChanged) this.throttles = this.newThrottles();
  }

  /** Whether `layer` (1-based) retries under these params. */
  retries(layer: number): boolean {
    return (
      this.params.maxAttempts > 1 &&
      (this.params.retryAt === "every" || layer === this.params.layers)
    );
  }

  /** Worst case backend attempts per user request: maxAttempts to the power of retrying layers. */
  maxAmplification(): number {
    let factor = 1;
    for (let layer = 1; layer <= this.params.layers; layer += 1)
      if (this.retries(layer)) factor *= this.params.maxAttempts;
    return factor;
  }

  get queueLength(): number {
    return this.queue.length - this.queueHead;
  }

  /** Drops backend capacity to `capacityFactor` of normal for `durationMs`, starting now. */
  startIncident(durationMs: number, capacityFactor: number): void {
    this.incidents.push({ from: this.now, until: this.now + durationMs, capacityFactor });
  }

  capacityFactorAt(ms: number): number {
    const incident = this.incidents.findLast((item) => ms >= item.from && ms < item.until);
    return incident ? incident.capacityFactor : 1;
  }

  /** Sends one user request now (in addition to the steady rate). */
  submit(): void {
    const bucket = this.bucket();
    bucket.users += 1;
    bucket.hops[0] = (bucket.hops[0] ?? 0) + 1;
    this.usersWaiting += 1;
    this.startAttempt({ layer: 1, parent: null, attempts: 0 });
  }

  /** Moves the clock forward in whole ticks. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end + 1e-9) {
      this.now += TICK_MS;
      this.tick();
    }
  }

  private tick(): void {
    this.bucket();
    this.expireAttempts();
    this.runScheduled();
    this.userCredit += (this.params.usersPerSecond * TICK_MS) / 1000;
    while (this.userCredit >= 1 - 1e-9) {
      this.userCredit -= 1;
      this.submit();
    }
    this.serve();
  }

  private bucket(): Bucket {
    const index = Math.floor((this.now - 1e-9) / BUCKET_MS);
    while (this.buckets.length <= Math.max(index, 0))
      this.buckets.push({
        start: this.buckets.length * BUCKET_MS,
        users: 0,
        userSucceeded: 0,
        userFailed: 0,
        offered: 0,
        served: 0,
        wasted: 0,
        rejected: 0,
        capacity: 0,
        hops: Array.from({ length: this.params.layers + 1 }, () => 0),
      });
    return this.buckets[Math.max(index, 0)] as Bucket;
  }

  private startAttempt(call: Call): void {
    call.attempts += 1;
    const index = call.layer - 1;
    this.attemptsByLayer[index] = (this.attemptsByLayer[index] ?? 0) + 1;
    if (call.attempts > 1) this.retriesByLayer[index] = (this.retriesByLayer[index] ?? 0) + 1;
    const hops = this.bucket().hops;
    hops[call.layer] = (hops[call.layer] ?? 0) + 1;
    if (call.layer < this.params.layers) {
      this.startAttempt({ layer: call.layer + 1, parent: call, attempts: 0 });
      return;
    }
    const bucket = this.bucket();
    bucket.offered += 1;
    if (this.queueLength >= QUEUE_LIMIT) {
      bucket.rejected += 1;
      this.schedule(this.now + TICK_MS, call, "rejected");
      return;
    }
    this.queue.push({ call, deadline: this.now + ATTEMPT_TIMEOUT_MS, timedOut: false });
  }

  private schedule(at: number, call: Call, kind: Scheduled["kind"]): void {
    this.seq += 1;
    this.scheduled.push({ at, seq: this.seq, call, kind });
  }

  private expireAttempts(): void {
    this.timeoutCursor = Math.max(this.timeoutCursor, this.queueHead);
    while (this.timeoutCursor < this.queue.length) {
      const attempt = this.queue[this.timeoutCursor];
      if (!attempt || attempt.deadline > this.now + 1e-9) break;
      attempt.timedOut = true;
      this.timeoutCursor += 1;
      this.onAttemptResult(attempt.call, false);
    }
  }

  private runScheduled(): void {
    const due = this.scheduled
      .filter((item) => item.at <= this.now + 1e-9)
      .sort((left, right) => left.at - right.at || left.seq - right.seq);
    if (due.length === 0) return;
    this.scheduled = this.scheduled.filter((item) => item.at > this.now + 1e-9);
    for (const item of due) {
      if (item.kind === "retry") this.startAttempt(item.call);
      else this.onAttemptResult(item.call, false);
    }
  }

  private serve(): void {
    const capacityPerTick =
      (this.params.capacityPerSecond * this.capacityFactorAt(this.now) * TICK_MS) / 1000;
    this.bucket().capacity += capacityPerTick;
    // Unused capacity does not carry over beyond one attempt's worth.
    this.capacityCredit = Math.min(this.capacityCredit + capacityPerTick, capacityPerTick + 1);
    while (this.capacityCredit >= 1 - 1e-9 && this.queueLength > 0) {
      this.capacityCredit -= 1;
      const attempt = this.queue[this.queueHead] as BackendAttempt;
      this.queueHead += 1;
      if (attempt.timedOut) {
        this.bucket().wasted += 1;
      } else {
        this.bucket().served += 1;
        this.onAttemptResult(attempt.call, true);
      }
    }
    if (this.queueHead > 4096) {
      this.queue.splice(0, this.queueHead);
      this.timeoutCursor -= this.queueHead;
      this.queueHead = 0;
    }
    if (this.queueLength === 0) this.capacityCredit = Math.min(this.capacityCredit, 1);
  }

  /** The result of `call`'s latest attempt downstream. */
  private onAttemptResult(call: Call, ok: boolean): void {
    const index = call.layer - 1;
    const throttle = this.throttles[index] ?? undefined;
    if (ok) {
      throttle?.recordSuccess();
      this.successesByLayer[index] = (this.successesByLayer[index] ?? 0) + 1;
      this.complete(call, true);
      return;
    }
    const policy: RetryPolicy = {
      maxAttempts: this.retries(call.layer) ? this.params.maxAttempts : 1,
      ...(this.params.backoff
        ? BACKOFF
        : { initialBackoffMs: 0, maxBackoffMs: 0, backoffMultiplier: 1 }),
    };
    const delay = nextRetryDelayMs(call.attempts, policy, throttle, this.random);
    if (delay === null) {
      this.complete(call, false);
      return;
    }
    this.schedule(this.now + Math.max(1, Math.round(delay / TICK_MS)) * TICK_MS, call, "retry");
  }

  private complete(call: Call, ok: boolean): void {
    if (call.parent) {
      this.onAttemptResult(call.parent, ok);
      return;
    }
    this.usersWaiting -= 1;
    const bucket = this.bucket();
    if (ok) bucket.userSucceeded += 1;
    else bucket.userFailed += 1;
  }

  /** Totals over buckets whose start is in [from, to). */
  totals(from = 0, to = Number.POSITIVE_INFINITY): Omit<Bucket, "start" | "hops"> {
    const sum = {
      users: 0,
      userSucceeded: 0,
      userFailed: 0,
      offered: 0,
      served: 0,
      wasted: 0,
      rejected: 0,
      capacity: 0,
    };
    for (const bucket of this.buckets) {
      if (bucket.start < from || bucket.start >= to) continue;
      for (const key of Object.keys(sum) as (keyof typeof sum)[]) sum[key] += bucket[key];
    }
    return sum;
  }

  /**
   * Backend attempts that arrived divided by user requests that started, over the last
   * `windowMs` of whole buckets: how many times the users' load the backend sees. Retries of
   * requests that started earlier land in the window too, so this can go above
   * maxAmplification(), which bounds the attempts of a single request.
   */
  amplification(windowMs = 2000): number {
    const end = Math.floor(this.now / BUCKET_MS) * BUCKET_MS;
    const sum = this.totals(end - windowMs, end);
    return sum.users === 0 ? 0 : sum.offered / sum.users;
  }

  /** Share of finished user requests that succeeded over the last `windowMs`, or -1. */
  userSuccessRate(windowMs = 2000): number {
    const end = Math.floor(this.now / BUCKET_MS) * BUCKET_MS;
    const sum = this.totals(end - windowMs, end);
    const done = sum.userSucceeded + sum.userFailed;
    return done === 0 ? -1 : sum.userSucceeded / done;
  }

  /**
   * After the last incident ended: the start of the first RECOVERY_BUCKETS buckets in a row in
   * which every finished user request succeeded and the backend was offered no more than its
   * capacity, or null if that has not happened yet. Undefined when no incident has ended.
   */
  recoveredAt(): number | null | undefined {
    const incident = this.incidents.at(-1);
    if (!incident || this.now < incident.until) return undefined;
    let runStart: number | null = null;
    let run = 0;
    for (const bucket of this.buckets) {
      if (bucket.start < incident.until || bucket.start + BUCKET_MS > this.now) continue;
      if (bucket.userFailed === 0 && bucket.offered <= bucket.capacity + 1e-9) {
        runStart ??= bucket.start;
        run += 1;
        if (run >= RECOVERY_BUCKETS) return runStart;
      } else {
        runStart = null;
        run = 0;
      }
    }
    return null;
  }
}

/** The scenario the catalog thumbnail replays: two layers, an outage, no budget, no recovery. */
export const THUMBNAIL_SCENARIO = {
  params: {
    layers: 2,
    maxAttempts: 3,
    retryAt: "every",
    backoff: false,
    budget: false,
    usersPerSecond: 50,
    capacityPerSecond: 100,
  },
  periodMs: 10_000,
  /** Shown when motion is reduced: the outage is over but load stays above capacity. */
  stillAtMs: 7_000,
  incident: { atMs: 1_500, durationMs: 2_000, capacityFactor: 0 },
} as const satisfies {
  params: SimulationParams;
  periodMs: number;
  stillAtMs: number;
  incident: { atMs: number; durationMs: number; capacityFactor: number };
};

/** Replays the thumbnail scenario from the start up to `ms`. */
export function replayThumbnail(ms: number): RetryStormSimulation {
  const { params, incident } = THUMBNAIL_SCENARIO;
  const simulation = new RetryStormSimulation(params);
  simulation.advance(Math.min(ms, incident.atMs));
  if (ms < incident.atMs) return simulation;
  simulation.startIncident(incident.durationMs, incident.capacityFactor);
  simulation.advance(ms - simulation.now);
  return simulation;
}
