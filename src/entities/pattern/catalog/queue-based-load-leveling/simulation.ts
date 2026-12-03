import { desiredConsumers, LevelingQueue } from "@/snippets/queue-based-load-leveling/loadLeveling";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the same burst, with and without a queue.
 * - Start: tasks send 20 requests/s to a service with 2 consumers of 20/s each (40/s).
 * - Event: from 2 s to 4 s the tasks send 80/s, then 20/s again.
 * - Top row, "direct": requests over the service's 40/s fail during the burst.
 * - Bottom row, "queue": the queue fills to about 80 during the burst and drains by about 8 s.
 * - Notice: the same burst ends in failures on top and in a wait on the bottom.
 */

/**
 * Queue-based load leveling model. Tasks send requests at a rate that changes over time; a
 * service works on them with `consumers`, each taking `serviceMs` per request.
 *
 * Model rules (one tick is 10 ms):
 * - "direct": a request that finds every consumer busy fails at once (the service is past
 *   what it can handle: in practice a timeout or a throttled call).
 * - "queue": every request becomes a message in a LevelingQueue; a free consumer takes the
 *   oldest. With `maxLength` the queue nacks new messages once full (reject-publish).
 * - `scaling`: every `evaluateEveryMs` the pool asks desiredConsumers(backlog, target, min,
 *   max); new consumers start `startupMs` later. The pool never scales in within a run.
 * - Service time is fixed; the rate at which consumers finish is the load on what they call.
 */

export const TICK_MS = 10;
export const SAMPLE_MS = 100;

export type Mode = "direct" | "queue";

/** From `fromMs` on, tasks send `rps` requests per second (until the next step). */
export interface LoadStep {
  readonly fromMs: number;
  readonly rps: number;
}

export interface Scaling {
  /** Acceptable backlog per consumer: acceptable latency / time per message. */
  readonly targetBacklog: number;
  readonly maxConsumers: number;
  readonly evaluateEveryMs: number;
  readonly startupMs: number;
}

export interface SimulationParams {
  readonly mode: Mode;
  readonly load: readonly LoadStep[];
  readonly consumers: number;
  readonly serviceMs: number;
  /** For "queue": x-max-length. Undefined: no limit. */
  readonly maxLength?: number;
  readonly scaling?: Scaling;
}

export interface Counters {
  offered: number;
  processed: number;
  /** "direct": requests that found the service busy. */
  failed: number;
  /** "queue" with maxLength: messages the queue nacked. */
  rejected: number;
  maxQueue: number;
  /** Longest a message waited before a consumer took it. */
  maxWaitMs: number;
}

export interface Sample {
  readonly atMs: number;
  readonly queue: number;
  readonly consumers: number;
  readonly offered: number;
  readonly processed: number;
  readonly failed: number;
  readonly rejected: number;
}

/** Requests per second at `ms`. */
export function rpsAt(load: readonly LoadStep[], ms: number): number {
  return load.findLast((step) => step.fromMs <= ms)?.rps ?? 0;
}

export class LoadLevelingSimulation {
  now = 0;
  readonly queue: LevelingQueue<number>;
  /** One slot per running consumer: when its current request is done, or null when free. */
  readonly slots: (number | null)[];
  /** Start times of consumers that are starting up. */
  readonly starting: number[] = [];
  readonly counters: Counters = {
    offered: 0,
    processed: 0,
    failed: 0,
    rejected: 0,
    maxQueue: 0,
    maxWaitMs: 0,
  };
  readonly history: Sample[];
  private debt = 0;
  private nextId = 1;

  constructor(readonly params: SimulationParams) {
    this.queue = new LevelingQueue<number>(params.maxLength);
    this.slots = Array.from({ length: params.consumers }, () => null);
    this.history = [this.sample()];
  }

  get offeredRps(): number {
    return rpsAt(this.params.load, this.now);
  }

  /** Requests per second the running consumers can finish. */
  get capacityRps(): number {
    return (this.slots.length * 1000) / this.params.serviceMs;
  }

  /** Per second over the last `windowMs` of recorded history. */
  rate(key: "offered" | "processed" | "failed" | "rejected", windowMs = 1000): number {
    const last = this.history.at(-1)!;
    const first = this.history.findLast((s) => s.atMs <= last.atMs - windowMs) ?? this.history[0]!;
    const span = last.atMs - first.atMs;
    return span === 0 ? 0 : Math.round(((last[key] - first[key]) * 1000) / span);
  }

  /** The highest one-second rate in the recorded history. */
  peakRate(key: "offered" | "processed" | "failed" | "rejected"): number {
    let peak = 0;
    for (const [i, sample] of this.history.entries()) {
      const from = this.history[i - 1000 / SAMPLE_MS];
      if (from) peak = Math.max(peak, sample[key] - from[key]);
    }
    return peak;
  }

  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick();
  }

  private tick(): void {
    this.now += TICK_MS;
    this.scale();
    this.finish();
    this.arrive();
    this.startWork();
    this.counters.maxQueue = Math.max(this.counters.maxQueue, this.queue.length);
    if (this.now % SAMPLE_MS === 0) this.history.push(this.sample());
  }

  private sample(): Sample {
    const { offered, processed, failed, rejected } = this.counters;
    return {
      atMs: this.now,
      queue: this.queue.length,
      consumers: this.slots.length,
      offered,
      processed,
      failed,
      rejected,
    };
  }

  private scale(): void {
    const scaling = this.params.scaling;
    if (!scaling) return;
    for (let i = this.starting.length - 1; i >= 0; i -= 1) {
      if (this.starting[i]! > this.now) continue;
      this.starting.splice(i, 1);
      this.slots.push(null);
    }
    if (this.now % scaling.evaluateEveryMs !== 0) return;
    const desired = desiredConsumers(
      this.queue.length,
      scaling.targetBacklog,
      this.params.consumers,
      scaling.maxConsumers,
    );
    const planned = this.slots.length + this.starting.length;
    for (let k = planned; k < desired; k += 1) this.starting.push(this.now + scaling.startupMs);
  }

  private finish(): void {
    for (const [i, endsAt] of this.slots.entries()) {
      if (endsAt === null || endsAt > this.now) continue;
      this.slots[i] = null;
      this.counters.processed += 1;
    }
  }

  private arrive(): void {
    this.debt += (this.offeredRps * TICK_MS) / 1000;
    while (this.debt >= 1) {
      this.debt -= 1;
      this.counters.offered += 1;
      const id = this.nextId++;
      if (this.params.mode === "direct") {
        const free = this.slots.indexOf(null);
        if (free === -1) {
          this.counters.failed += 1;
        } else this.slots[free] = this.now + this.params.serviceMs;
        continue;
      }
      if (this.queue.publish(id, this.now) === "nack") this.counters.rejected += 1;
    }
  }

  private startWork(): void {
    if (this.params.mode !== "queue") return;
    for (let i = 0; i < this.slots.length; i += 1) {
      if (this.slots[i] !== null) continue;
      const message = this.queue.take();
      if (!message) return;
      this.counters.maxWaitMs = Math.max(this.counters.maxWaitMs, this.now - message.enqueuedAt);
      this.slots[i] = this.now + this.params.serviceMs;
    }
  }
}

/** The burst both the thumbnail and the first two chapters use. */
export const BURST: readonly LoadStep[] = [
  { fromMs: 0, rps: 20 },
  { fromMs: 2000, rps: 80 },
  { fromMs: 4000, rps: 20 },
];

/** Load that stays above the service's 40/s. */
export const SUSTAINED: readonly LoadStep[] = [{ fromMs: 0, rps: 60 }];

export const BASE_PARAMS = {
  mode: "direct",
  load: BURST,
  consumers: 2,
  serviceMs: 50,
} as const satisfies SimulationParams;

export const THUMBNAIL_SCENARIO = {
  rows: ["direct", "queue"],
  periodMs: 10_000,
  runMs: 9000,
  /** Shown when motion is reduced: the end of the burst, the queue at its peak. */
  stillAtMs: 4000,
} as const satisfies {
  rows: readonly Mode[];
  periodMs: number;
  runMs: number;
  stillAtMs: number;
};

/** Replays `params` from the start up to `ms`, in whole ticks. */
export function replay(params: SimulationParams, ms: number): LoadLevelingSimulation {
  const sim = new LoadLevelingSimulation(params);
  sim.advance(Math.floor(ms / TICK_MS) * TICK_MS);
  return sim;
}
