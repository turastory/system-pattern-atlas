import {
  BUCKET_MS,
  LoadSheddingSimulation,
  offeredRps,
  THUMBNAIL_SCENARIO,
  type Bucket,
  type LoadPoint,
  type Mode,
  type SimulationParams,
} from "@/entities/pattern/catalog/load-shedding/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { Permit } from "@/shared/sim/permits";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

export const MODES = [
  "none",
  "queue-timeout",
  "adaptive-concurrency",
] as const satisfies readonly Mode[];

/** Runs start this far into simulation time, so Envoy has measured minRTT before the stage. */
export const WARMUP_MS = THUMBNAIL_SCENARIO.warmupMs;

/** A surge climbs for RAMP_MS and holds for HOLD_MS, as in the thumbnail scenario. */
export const RAMP_MS = 2000;
export const HOLD_MS = 5000;
export const BASE_RPS = 120;

/** Requests per second the workers can finish: workers x 1000 / serviceMs. */
export function capacityRps(params: SimulationParams): number {
  return (params.workers * 1000) / params.serviceMs;
}

/**
 * The offered-load curve the three runs share. The runs read `points` every tick, so a surge or
 * a new peak changes their load at once. The first surge is the thumbnail's (2 s to 9 s).
 */
export class LoadPlan {
  readonly points: LoadPoint[];
  private surgeStart = WARMUP_MS + 2000;
  private surgeEnd = WARMUP_MS + 9010;

  constructor(public peak = 240) {
    this.points = [
      { atMs: 0, rps: BASE_RPS },
      { atMs: this.surgeStart, rps: BASE_RPS },
      { atMs: this.surgeStart + RAMP_MS, rps: peak },
      { atMs: this.surgeEnd - 10, rps: peak },
      { atMs: this.surgeEnd, rps: BASE_RPS },
    ];
  }

  surging(now: number): boolean {
    return now >= this.surgeStart && now < this.surgeEnd;
  }

  /** Time left in the current surge, or 0. */
  remaining(now: number): number {
    return this.surging(now) ? this.surgeEnd - now : 0;
  }

  startSurge(now: number): void {
    if (this.surging(now)) return;
    this.surgeStart = now;
    this.surgeEnd = now + RAMP_MS + HOLD_MS + 10;
    this.points.push(
      { atMs: now, rps: BASE_RPS },
      { atMs: now + RAMP_MS, rps: this.peak },
      { atMs: this.surgeEnd - 10, rps: this.peak },
      { atMs: this.surgeEnd, rps: BASE_RPS },
    );
  }

  /** A new peak applies to the surge under way (from now) and to later ones. */
  setPeak(now: number, peak: number): void {
    this.peak = peak;
    if (!this.surging(now)) return;
    const current = offeredRps(this.points, now);
    while ((this.points.at(-1)?.atMs ?? -1) > now) this.points.pop();
    const rampEnd = this.surgeStart + RAMP_MS;
    this.points.push(
      { atMs: now, rps: current },
      { atMs: Math.max(rampEnd, now + 10), rps: peak },
      { atMs: this.surgeEnd - 10, rps: peak },
      { atMs: this.surgeEnd, rps: BASE_RPS },
    );
  }
}

/** The three runs the stage compares, on the same load. */
export type Runs = Record<Mode, LoadSheddingSimulation>;

export function newRuns(params: SimulationParams, load: readonly LoadPoint[]): Runs {
  const run = (mode: Mode) => {
    const sim = new LoadSheddingSimulation({ ...params, mode, load });
    sim.advance(WARMUP_MS);
    return sim;
  };
  return {
    none: run("none"),
    "queue-timeout": run("queue-timeout"),
    "adaptive-concurrency": run("adaptive-concurrency"),
  };
}

/**
 * The thumbnail's three runs, advanced forward between frames instead of replayed from 0 each
 * frame (the queue without shedding holds hundreds of requests). Starts over when the loop wraps.
 */
export class ThumbnailReplay {
  private runs = ThumbnailReplay.fresh();

  private static fresh(): Runs {
    const run = (mode: Mode) => new LoadSheddingSimulation({ ...THUMBNAIL_SCENARIO.base, mode });
    return {
      none: run("none"),
      "queue-timeout": run("queue-timeout"),
      "adaptive-concurrency": run("adaptive-concurrency"),
    };
  }

  /** The runs at loop time `loopMs` (whole 10 ms ticks, after the warmup). */
  at(loopMs: number): Runs {
    const target = WARMUP_MS + Math.floor(loopMs / 10) * 10;
    if (this.runs.none.now > target) this.runs = ThumbnailReplay.fresh();
    for (const mode of MODES) {
      const sim = this.runs[mode];
      if (sim.now < target) sim.advance(target - sim.now);
    }
    return this.runs;
  }
}

/** Rates per second over the last second of closed buckets, and the latest p90. */
export interface Rates {
  readonly offered: number;
  readonly ok: number;
  /** 503 from the gate or from the queue-age check. */
  readonly shed: number;
  readonly timeout: number;
  readonly wasted: number;
  readonly latencyP90: number | null;
}

export function recentRates(sim: LoadSheddingSimulation, buckets = 2): Rates {
  const last = sim.buckets.slice(-buckets);
  const perSecond = (pick: (b: Bucket) => number) =>
    last.length === 0
      ? 0
      : Math.round((last.reduce((sum, b) => sum + pick(b), 0) * 1000) / (last.length * BUCKET_MS));
  const latency = sim.buckets.at(-1)?.latencyP90 ?? null;
  return {
    offered: perSecond((b) => b.counters.offered),
    ok: perSecond((b) => b.counters.ok),
    shed: perSecond((b) => b.counters.rejected + b.counters.dropped),
    timeout: perSecond((b) => b.counters.timeout),
    wasted: perSecond((b) => b.counters.wasted),
    latencyP90: latency,
  };
}

/**
 * Queue cells, oldest at the right (the exit): red once its client has left (the work will be
 * wasted), amber once it is older than the queue-age limit (it will be dropped), ink otherwise.
 * Returns `slots` tones with free cells (idle) at the left, and how many more wait beyond them.
 */
export function queueCells(
  sim: LoadSheddingSimulation,
  slots: number,
): { tones: Tone[]; overflow: number; stale: number; expiring: number } {
  const { queue, now, params } = sim;
  const toneOf = (arrivedAt: number, abandoned: boolean): Tone => {
    if (abandoned) return "fail";
    if (params.mode === "queue-timeout" && now - arrivedAt > params.maxQueueMs) return "block";
    return "on";
  };
  const shown = queue.slice(0, slots).map((r) => toneOf(r.arrivedAt, r.abandoned));
  return {
    tones: [...Array<Tone>(slots - shown.length).fill("idle"), ...shown.reverse()],
    overflow: Math.max(0, queue.length - slots),
    stale: queue.filter((r) => r.abandoned).length,
    expiring: shown.filter((tone) => tone === "block").length,
  };
}

/** Worker cells: ink while it works for a waiting client, red while its client has left. */
export function workerPermits(sim: LoadSheddingSimulation): (Permit | null)[] {
  return sim.workers.map((request) =>
    request ? { tone: request.abandoned ? ("fail" as const) : ("on" as const) } : null,
  );
}

/** Concurrency limit and in-flight count of the adaptive run, sampled every SAMPLE_MS. */
export const SAMPLE_MS = 100;
export const LIMIT_SAMPLES = 200;

export class LimitHistory {
  readonly limit: number[] = [];
  readonly inFlight: number[] = [];
  private nextAt = 0;

  record(sim: LoadSheddingSimulation): void {
    const controller = sim.controller;
    if (!controller || sim.now < this.nextAt) return;
    this.limit.push(controller.concurrencyLimit);
    this.inFlight.push(Math.max(1, controller.inFlight));
    if (this.limit.length > LIMIT_SAMPLES) {
      this.limit.shift();
      this.inFlight.shift();
    }
    this.nextAt = sim.now - (sim.now % SAMPLE_MS) + SAMPLE_MS;
  }
}

/**
 * Dots moving along a lane at a rate (drawing only): up to `max` evenly spaced, as many as
 * `rate` per `per`, crossing in `hopMs`.
 */
export function flowDots(rate: number, now: number, hopMs: number, per = 40, max = 6): number[] {
  const count = Math.min(max, Math.round(rate / per));
  if (count <= 0) return [];
  const phase = (now % hopMs) / hopMs;
  return Array.from({ length: count }, (_, k) => (phase + k / count) % 1);
}

/** A goodput that fell below half of what the server could have answered is a failure. */
export function goodputTone(rates: Rates, capacity: number): Tone {
  const possible = Math.min(rates.offered, capacity);
  return possible > 0 && rates.ok < possible * 0.5 ? "fail" : "on";
}

/** p90 at or past the client's timeout means callers are giving up. */
export function latencyTone(latency: number | null, clientTimeoutMs: number): Tone {
  return latency !== null && latency >= clientTimeoutMs ? "fail" : "on";
}
