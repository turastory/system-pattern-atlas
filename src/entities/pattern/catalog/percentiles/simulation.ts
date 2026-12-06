import { createRng } from "@/shared/sim/rng";
import { mean, percentile } from "@/snippets/percentiles/percentiles";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: requests arrive at a steady rate and almost all answer in a few milliseconds.
 * - Event: the service pauses once; the requests that arrive during the pause wait for it to end.
 * - Notice: the dots of the pause stand far above the rest. The running p99 line jumps up with
 *   them, while the mean line barely leaves the floor.
 */

/**
 * Latency of a steady stream of requests to a service that pauses. Model rules:
 * - Request i arrives at i * 1000 / `rate` ms and takes a seeded random time between
 *   `fastMinMs` and `fastMaxMs`.
 * - A request that arrives during a stall waits for the stall to end, then takes its usual time.
 * - Latency counts from arrival, like the recorded runs' open-loop generator.
 * Numbers this model produces are about the model, not about any real system.
 */

export interface Stall {
  readonly fromMs: number;
  readonly toMs: number;
}

export interface SimulationParams {
  /** Requests per second. */
  readonly rate: number;
  readonly durationMs: number;
  readonly fastMinMs: number;
  readonly fastMaxMs: number;
  readonly stalls: readonly Stall[];
}

export interface Request {
  readonly id: number;
  readonly atMs: number;
  readonly latencyMs: number;
  /** Arrived during a stall. */
  readonly isStalled: boolean;
}

export interface Run {
  readonly params: SimulationParams;
  readonly requests: readonly Request[];
}

export function simulate(params: SimulationParams, seed = 1): Run {
  const random = createRng(seed);
  const total = Math.floor((params.durationMs * params.rate) / 1000);
  const requests: Request[] = [];
  for (let id = 0; id < total; id += 1) {
    const atMs = (id * 1000) / params.rate;
    const work = params.fastMinMs + random() * (params.fastMaxMs - params.fastMinMs);
    const stall = params.stalls.find((item) => atMs >= item.fromMs && atMs < item.toMs);
    const latencyMs = Math.round(((stall ? stall.toMs - atMs : 0) + work) * 10) / 10;
    requests.push({ id, atMs, latencyMs, isStalled: stall !== undefined });
  }
  return { params, requests };
}

export interface Stats {
  readonly count: number;
  readonly meanMs: number;
  readonly p50Ms: number;
  readonly p90Ms: number;
  readonly p99Ms: number;
  readonly p999Ms: number;
  readonly maxMs: number;
}

/** Mean and nearest-rank percentiles of the requests answered by `ms` (all when omitted). */
export function stats(run: Run, ms = Infinity): Stats | null {
  const done = run.requests
    .filter((request) => request.atMs + request.latencyMs <= ms)
    .map((request) => request.latencyMs);
  if (done.length === 0) return null;
  return {
    count: done.length,
    meanMs: mean(done),
    p50Ms: percentile(done, 0.5),
    p90Ms: percentile(done, 0.9),
    p99Ms: percentile(done, 0.99),
    p999Ms: percentile(done, 0.999),
    maxMs: Math.max(...done),
  };
}

/** When the last request is answered. */
export function endMs(run: Run): number {
  return Math.max(...run.requests.map((request) => request.atMs + request.latencyMs));
}

/** Latencies sorted from fastest to slowest, the curve percentiles are read from. */
export function sortedLatencies(run: Run): number[] {
  return run.requests.map((request) => request.latencyMs).sort((a, b) => a - b);
}

/** 100 requests/s for 6 s, 1 to 4 ms each, one 300 ms pause: stalled 5% of the time. */
export const BASE_PARAMS: SimulationParams = {
  rate: 100,
  durationMs: 6000,
  fastMinMs: 1,
  fastMaxMs: 4,
  stalls: [{ fromMs: 3600, toMs: 3900 }],
};

export const THUMBNAIL_SCENARIO = {
  params: BASE_PARAMS,
  seed: 1,
  /** Shown when motion is reduced: the run's end, with both lines settled. */
  stillAtMs: BASE_PARAMS.durationMs,
} as const;
