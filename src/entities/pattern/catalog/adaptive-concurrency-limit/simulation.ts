import {
  AimdLimit,
  ConcurrencyLimiter,
  FixedLimit,
  GradientLimit,
  type AimdConfig,
  type GradientConfig,
  type LimitAlgorithm,
  type Ticket,
} from "@/snippets/adaptive-concurrency-limit/concurrencyLimit";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): 800 requests/s reach a server with 32 workers
 * that each take 50 ms (640/s), behind a GradientLimit.
 * - Start: the limit sits at 36, the 32 requests a free server holds plus queueSize 4.
 * - Event: at 2 s half the workers go away (16 left, 320/s).
 * - Notice: latency rises for a moment and the limit falls to about 20 on its own; latency comes
 *   back near minRTT while the excess is rejected.
 */

/**
 * Adaptive concurrency limit simulation: open-loop arrivals at a fixed rate meet the limiter from
 * the TypeScript example in front of a server with a FIFO queue and a pool of workers. The run
 * is computed up front in 1 ms ticks, so a scene can be drawn at any time.
 *
 * Model rules:
 * - Requests arrive every 1000 / arrivalRps ms. The limiter admits one while inflight < limit
 *   and rejects it at once otherwise; a rejected request is not retried.
 * - An admitted request waits in the server's queue for a free worker, then takes the serviceMs
 *   of the phase in force when it starts. Its latency is wait plus service.
 * - When a phase lowers the number of workers, requests already running finish; new ones start
 *   only while fewer than `workers` are busy.
 * - The limiter hears about a request when it finishes; nothing times out or is retried.
 */

export interface ServerPhase {
  readonly fromMs: number;
  readonly workers: number;
  readonly serviceMs: number;
}

export type LimitSpec =
  | { readonly kind: "fixed"; readonly limit: number }
  | { readonly kind: "aimd"; readonly config: AimdConfig }
  | { readonly kind: "gradient"; readonly config: GradientConfig };

export interface SimulationParams {
  readonly limit: LimitSpec;
  readonly arrivalRps: number;
  /** Sorted by fromMs; the first starts at 0. */
  readonly server: readonly ServerPhase[];
  readonly runMs: number;
}

/** The run every FRAME_MS. Rates and latency look back over RECENT_MS. */
export interface Frame {
  readonly t: number;
  readonly limit: number;
  readonly inflight: number;
  readonly busy: number;
  readonly queued: number;
  readonly workers: number;
  /** p90 latency of requests that finished in the last RECENT_MS (0 if none). */
  readonly latencyP90: number;
  /** Finished and rejected requests per second over the last RECENT_MS. */
  readonly doneRps: number;
  readonly rejectedRps: number;
  /** GradientLimit's minRtt (0 for other algorithms or before it is known). */
  readonly minRtt: number;
}

export const FRAME_MS = 10;
export const RECENT_MS = 200;

interface Running {
  readonly ticket: Ticket;
  readonly doneAt: number;
}

function algorithmOf(spec: LimitSpec): LimitAlgorithm {
  if (spec.kind === "fixed") return new FixedLimit(spec.limit);
  if (spec.kind === "aimd") return new AimdLimit(spec.config);
  return new GradientLimit(spec.config);
}

export function phaseAt(server: readonly ServerPhase[], ms: number): ServerPhase {
  let current = server[0]!;
  for (const phase of server) if (phase.fromMs <= ms) current = phase;
  return current;
}

/** Requests per second the workers finish with no queue: workers x 1000 / serviceMs. */
export function capacityRps(phase: ServerPhase): number {
  return (phase.workers * 1000) / phase.serviceMs;
}

function p90(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(0.9 * sorted.length) - 1)]!;
}

export class ConcurrencyRun {
  readonly frames: readonly Frame[];
  /** Totals over the whole run. */
  readonly totals: { readonly arrived: number; readonly rejected: number; readonly done: number };
  /** Finish time and latency of every finished request, in finish order. */
  private readonly finished: readonly { readonly at: number; readonly rtt: number }[];
  private readonly rejections: readonly number[];

  constructor(readonly params: SimulationParams) {
    const algorithm = algorithmOf(params.limit);
    const limiter = new ConcurrencyLimiter(algorithm);
    const queue: Ticket[] = [];
    let running: Running[] = [];
    const finished: { at: number; rtt: number }[] = [];
    const rejections: number[] = [];
    const frames: Frame[] = [];
    const gap = 1000 / params.arrivalRps;
    let nextArrival = 0;
    let arrived = 0;

    for (let t = 0; t <= params.runMs; t += 1) {
      const phase = phaseAt(params.server, t);
      const still: Running[] = [];
      for (const job of running) {
        if (job.doneAt > t) {
          still.push(job);
          continue;
        }
        limiter.release(job.ticket, t);
        finished.push({ at: t, rtt: t - job.ticket.startMs });
      }
      running = still;
      while (nextArrival <= t) {
        arrived += 1;
        const ticket = limiter.tryAcquire(t);
        if (ticket) queue.push(ticket);
        else rejections.push(t);
        nextArrival = arrived * gap;
      }
      while (running.length < phase.workers && queue.length > 0) {
        running.push({ ticket: queue.shift()!, doneAt: t + phase.serviceMs });
      }
      if (t % FRAME_MS === 0) {
        const from = t - RECENT_MS;
        const recent = [];
        for (let i = finished.length - 1; i >= 0 && finished[i]!.at > from; i -= 1) {
          recent.push(finished[i]!.rtt);
        }
        let rejectedRecent = 0;
        for (let i = rejections.length - 1; i >= 0 && rejections[i]! > from; i -= 1) {
          rejectedRecent += 1;
        }
        frames.push({
          t,
          limit: limiter.limit,
          inflight: limiter.inflight,
          busy: running.length,
          queued: queue.length,
          workers: phase.workers,
          latencyP90: p90(recent),
          doneRps: (recent.length * 1000) / RECENT_MS,
          rejectedRps: (rejectedRecent * 1000) / RECENT_MS,
          minRtt: algorithm instanceof GradientLimit ? algorithm.minRttMs : 0,
        });
      }
    }
    this.frames = frames;
    this.finished = finished;
    this.rejections = rejections;
    this.totals = { arrived, rejected: rejections.length, done: finished.length };
  }

  /** The frame at or before `ms`. */
  at(ms: number): Frame {
    const index = Math.max(0, Math.min(this.frames.length - 1, Math.floor(ms / FRAME_MS)));
    return this.frames[index]!;
  }

  /** p90 latency, finished per second and rejected per second over [fromMs, toMs). */
  summary(fromMs: number, toMs: number): { p90: number; doneRps: number; rejectedRps: number } {
    const rtts = this.finished.filter((f) => f.at >= fromMs && f.at < toMs).map((f) => f.rtt);
    const rejected = this.rejections.filter((at) => at >= fromMs && at < toMs).length;
    const seconds = (toMs - fromMs) / 1000;
    return {
      p90: p90(rtts),
      doneRps: Math.round(rtts.length / seconds),
      rejectedRps: Math.round(rejected / seconds),
    };
  }

  /** Lowest and highest limit over [fromMs, toMs). */
  limitRange(fromMs: number, toMs: number): { min: number; max: number } {
    const limits = this.frames.filter((f) => f.t >= fromMs && f.t < toMs).map((f) => f.limit);
    return { min: Math.min(...limits), max: Math.max(...limits) };
  }
}

/** 32 workers at 50 ms (640/s); half of them go away at 2 s. */
export const HALF_WORKERS: readonly ServerPhase[] = [
  { fromMs: 0, workers: 32, serviceMs: 50 },
  { fromMs: 2000, workers: 16, serviceMs: 50 },
];

/** 32 workers; every request takes 100 ms instead of 50 ms from 1 s (a slower dependency). */
export const SLOWER_SERVICE: readonly ServerPhase[] = [
  { fromMs: 0, workers: 32, serviceMs: 50 },
  { fromMs: 1000, workers: 32, serviceMs: 100 },
];

/**
 * The latency-based limit the story and thumbnail run, as in concurrencyLimit.ts. rttTolerance is 1
 * so the gradient is the blog's RTTnoload / RTTactual; GradientLimit's own default is 2.0.
 */
export const GRADIENT: GradientConfig = {
  initialLimit: 36,
  minLimit: 4,
  maxConcurrency: 200,
  rttTolerance: 1,
  windowMs: 100,
};

export const THUMBNAIL_SCENARIO = {
  base: {
    limit: { kind: "gradient", config: GRADIENT },
    arrivalRps: 800,
    server: HALF_WORKERS,
    runMs: 4500,
  },
  periodMs: 6_000,
  /** Shown when motion is reduced: after the limit has settled on the smaller server. */
  stillAtMs: 3_600,
} as const satisfies { base: SimulationParams; periodMs: number; stillAtMs: number };
