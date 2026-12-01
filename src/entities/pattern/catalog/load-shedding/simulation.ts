import { createRng } from "@/shared/sim/rng";
import {
  CONFIG_NAMES,
  GradientController,
  isStale,
  percentile,
  type GradientControllerConfig,
} from "@/snippets/load-shedding/loadShedding";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the same server run three ways, side by side.
 * - Start: 8 workers at ~50 ms per request (capacity ~160/s) get 120 requests/s; clients wait 1 s.
 * - Event: from 2 s to 4 s offered load climbs to 240/s and stays there until 9 s, then drops
 *   back to 120/s. (Each run starts 2 s earlier so Envoy has measured minRTT; see warmupMs.)
 * - Notice: with no shedding the queue grows until every answer is later than 1 s and goodput
 *   falls to 0, and it stays 0 after the load drops while the stale queue drains. With Envoy
 *   adaptive_concurrency the excess gets 503 at once and accepted requests keep answering in
 *   about 100 ms at full goodput. Dropping requests older than 500 ms keeps goodput but not latency.
 */

/**
 * Load shedding simulation: a server with a fixed number of workers and a FIFO queue, offered a
 * load that rises past its capacity. Three setups:
 * - "none": every request is queued.
 * - "queue-timeout": a worker drops a request that waited more than `maxQueueMs` (isStale).
 * - "adaptive-concurrency": GradientController from the TypeScript example (Envoy's
 *   adaptive_concurrency rules) sits in front and answers 503 over its limit.
 *
 * Model rules (one tick is 10 ms):
 * - Requests arrive evenly at the offered rate. A request takes about `serviceMs` of one worker
 *   (75% to 125%).
 * - A client gives up after `clientTimeoutMs`. The server doesn't know: a queued or running
 *   request whose client left still takes a worker, and finishing it is wasted work. For
 *   adaptive concurrency the proxy sees the stream end and frees the slot without a sample.
 * - Rejecting or dropping costs nothing here. Real servers pay something for each rejection.
 * - Goodput counts answers that reach the client within its timeout.
 */

export { CONFIG_NAMES };

export const TICK_MS = 10;
/** Width of one chart bucket. */
export const BUCKET_MS = 500;

export type Mode = "none" | "queue-timeout" | "adaptive-concurrency";

/** A point of the offered-load curve; the rate changes linearly between points. */
export interface LoadPoint {
  readonly atMs: number;
  readonly rps: number;
}

export interface SimulationParams {
  readonly mode: Mode;
  readonly workers: number;
  /** Median work per request. */
  readonly serviceMs: number;
  readonly clientTimeoutMs: number;
  /** For "queue-timeout": the longest a request may wait before a worker takes it. */
  readonly maxQueueMs: number;
  /** For "adaptive-concurrency": Envoy's gradient_controller_config, as in envoy.yaml. */
  readonly adaptiveConcurrency: GradientControllerConfig;
  readonly load: readonly LoadPoint[];
}

export type Outcome =
  | "ok" // answered within the client's timeout: goodput
  | "rejected" // 503 from adaptive_concurrency, at once
  | "dropped" // 503 from the server's queue-age check
  | "timeout"; // the client gave up first

export interface Request {
  readonly id: number;
  readonly arrivedAt: number;
  /** The client gave up; the server still holds the request. */
  abandoned: boolean;
  /** When its worker finishes it; Infinity while queued. */
  endsAt: number;
}

export interface Counters {
  offered: number;
  ok: number;
  rejected: number;
  dropped: number;
  timeout: number;
  /** Requests the server finished after their client had left. */
  wasted: number;
}

/** One chart bucket of BUCKET_MS. */
export interface Bucket {
  readonly startMs: number;
  readonly counters: Counters;
  /** Time until admitted requests got an answer (ok, dropped or timeout): p50 and p90. */
  readonly latencyP50: number | null;
  readonly latencyP90: number | null;
}

/** Offered rate at `ms`, from the load curve. */
export function offeredRps(load: readonly LoadPoint[], ms: number): number {
  const next = load.findIndex((p) => p.atMs > ms);
  if (next === -1) return load[load.length - 1]!.rps;
  if (next === 0) return load[0]!.rps;
  const a = load[next - 1]!;
  const b = load[next]!;
  return a.rps + ((b.rps - a.rps) * (ms - a.atMs)) / (b.atMs - a.atMs);
}

const emptyCounters = (): Counters => ({
  offered: 0,
  ok: 0,
  rejected: 0,
  dropped: 0,
  timeout: 0,
  wasted: 0,
});

export class LoadSheddingSimulation {
  now = 0;
  /** One slot per worker: the request it is working on, or null. */
  readonly workers: (Request | null)[];
  readonly queue: Request[] = [];
  readonly counters: Counters = emptyCounters();
  readonly buckets: Bucket[] = [];
  readonly controller: GradientController | null;
  private bucket: Counters = emptyCounters();
  private bucketLatencies: number[] = [];
  private arrivalDebt = 0;
  private nextId = 1;
  private readonly random: () => number;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    this.workers = Array.from({ length: params.workers }, () => null);
    this.controller =
      params.mode === "adaptive-concurrency"
        ? new GradientController(params.adaptiveConcurrency, 0, createRng(seed + 1))
        : null;
  }

  get offeredRps(): number {
    return offeredRps(this.params.load, this.now);
  }

  /** Moves the clock forward by whole ticks. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick();
  }

  private tick(): void {
    this.now += TICK_MS;
    this.controller?.advance(this.now);
    this.finishWork();
    this.expireClients();
    this.arrive();
    this.startWork();
    if (this.now % BUCKET_MS === 0) this.closeBucket();
  }

  private finishWork(): void {
    for (const [i, request] of this.workers.entries()) {
      if (!request || request.endsAt > this.now) continue;
      this.workers[i] = null;
      if (request.abandoned) {
        this.count("wasted");
      } else {
        this.answer(request, "ok");
        this.controller?.onComplete(request.arrivedAt, this.now);
      }
    }
  }

  private expireClients(): void {
    const { clientTimeoutMs } = this.params;
    const holding = [...this.queue, ...this.workers.filter((r): r is Request => r !== null)];
    for (const request of holding) {
      if (request.abandoned || this.now - request.arrivedAt < clientTimeoutMs) continue;
      request.abandoned = true;
      this.answer(request, "timeout");
      this.controller?.onCancel(this.now);
    }
  }

  private arrive(): void {
    this.arrivalDebt += (offeredRps(this.params.load, this.now) * TICK_MS) / 1000;
    while (this.arrivalDebt >= 1) {
      this.arrivalDebt -= 1;
      this.count("offered");
      const request: Request = {
        id: this.nextId++,
        arrivedAt: this.now,
        abandoned: false,
        endsAt: Infinity,
      };
      if (this.controller && !this.controller.tryAcquire(this.now)) {
        this.count("rejected");
        continue;
      }
      this.queue.push(request);
    }
  }

  private startWork(): void {
    for (let i = 0; i < this.workers.length; i += 1) {
      if (this.workers[i]) continue;
      const request = this.takeNext();
      if (!request) return;
      const workMs = this.params.serviceMs * (0.75 + 0.5 * this.random());
      request.endsAt = this.now + Math.max(1, Math.round(workMs / TICK_MS)) * TICK_MS;
      this.workers[i] = request;
    }
  }

  private takeNext(): Request | null {
    while (this.queue.length > 0) {
      const request = this.queue.shift()!;
      if (
        this.params.mode === "queue-timeout" &&
        isStale(request.arrivedAt, this.now, this.params.maxQueueMs)
      ) {
        if (!request.abandoned) this.answer(request, "dropped");
        continue;
      }
      return request;
    }
    return null;
  }

  private answer(request: Request, outcome: "ok" | "dropped" | "timeout"): void {
    this.count(outcome);
    this.bucketLatencies.push(this.now - request.arrivedAt);
  }

  private count(key: keyof Counters): void {
    this.counters[key] += 1;
    this.bucket[key] += 1;
  }

  private closeBucket(): void {
    const latencies = this.bucketLatencies;
    this.buckets.push({
      startMs: this.now - BUCKET_MS,
      counters: this.bucket,
      latencyP50: latencies.length > 0 ? percentile(latencies, 50) : null,
      latencyP90: latencies.length > 0 ? percentile(latencies, 90) : null,
    });
    this.bucket = emptyCounters();
    this.bucketLatencies = [];
  }
}

/** Envoy settings from envoy.yaml (checked by envoy.test.ts). */
export const ENVOY_ADAPTIVE_CONCURRENCY: GradientControllerConfig = {
  concurrencyUpdateIntervalMs: 100,
  maxConcurrencyLimit: 1000,
  sampleAggregatePercentile: 90,
  minRttIntervalMs: 60_000,
  requestCount: 50,
  jitter: 10,
  minConcurrency: 3,
  buffer: 25,
};

/**
 * The thumbnail, in loop time: 120/s, climbing to 240/s from 2 s to 4 s, back to 120/s at 9 s.
 * Each run starts `warmupMs` earlier, so adaptive_concurrency has finished its first minRTT
 * measurement (the limit sits at min_concurrency until then) before the loop begins.
 */
export const THUMBNAIL_SCENARIO = {
  warmupMs: 2000,
  base: {
    mode: "none",
    workers: 8,
    serviceMs: 50,
    clientTimeoutMs: 1000,
    maxQueueMs: 500,
    adaptiveConcurrency: ENVOY_ADAPTIVE_CONCURRENCY,
    // Simulation time: loop time + warmupMs.
    load: [
      { atMs: 0, rps: 120 },
      { atMs: 4000, rps: 120 },
      { atMs: 6000, rps: 240 },
      { atMs: 11_000, rps: 240 },
      { atMs: 11_010, rps: 120 },
    ],
  },
  periodMs: 12_000,
  /** Shown when motion is reduced: overload, no-shedding goodput already at 0. */
  stillAtMs: 8_000,
} as const satisfies {
  warmupMs: number;
  base: SimulationParams;
  periodMs: number;
  stillAtMs: number;
};

/** Replays one run of the thumbnail scenario up to loop time `ms`, in 50 ms steps. */
export function replayThumbnail(mode: Mode, ms: number): LoadSheddingSimulation {
  const simulation = new LoadSheddingSimulation({ ...THUMBNAIL_SCENARIO.base, mode });
  const end = THUMBNAIL_SCENARIO.warmupMs + ms;
  const step = 50;
  while (simulation.now + step <= end) simulation.advance(step);
  return simulation;
}
