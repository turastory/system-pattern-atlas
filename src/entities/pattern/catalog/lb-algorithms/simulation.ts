import { createRng } from "@/shared/sim/rng";
import {
  HashRing,
  leastRequest,
  moduloPick,
  powerOfTwo,
  randomPick,
  roundRobin,
} from "@/snippets/lb-algorithms/pickers";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: four backends behind one balancer; d is four times slower than a, b and c.
 * - Event: the same arrivals go through round robin and through two random choices.
 * - Notice: under round robin d's queue keeps growing (amber), under two choices every queue
 *   stays short.
 */

/**
 * One balancer in front of backends that each run `workers` requests at a time for `serviceMs`
 * each; more wait in a first-in first-out queue. Requests arrive as a seeded Poisson stream at
 * `rate` per second for `durationMs`. Model rules:
 * - `policy` picks the backend with the TypeScript example's pickers. In flight counts a
 *   backend's running and queued requests.
 * - `staleMs` > 0: the balancer sees in-flight counts as they were at the last refresh, every
 *   `staleMs`, as when load reports arrive late or many balancers share one view.
 * Numbers this model produces are about the model, not about any real system.
 */

export type Policy = "round-robin" | "least-request" | "two-choices" | "random";

export interface BackendSpec {
  readonly name: string;
  readonly serviceMs: number;
}

export interface SimulationParams {
  readonly policy: Policy;
  readonly backends: readonly BackendSpec[];
  readonly workers: number;
  readonly rate: number;
  readonly durationMs: number;
  readonly staleMs: number;
}

export interface Job {
  readonly id: number;
  readonly backend: number;
  readonly at: number;
  readonly finish: number;
}

export interface Run {
  readonly params: SimulationParams;
  readonly jobs: readonly Job[];
  readonly endMs: number;
}

export function simulate(params: SimulationParams, seed = 1): Run {
  // Separate streams, so every policy sees the same arrivals.
  const arrivals = createRng(seed);
  const random = createRng(seed + 1_000);
  const count = params.backends.length;
  const nextRoundRobin = roundRobin(count);
  const free: number[][] = params.backends.map(() =>
    Array.from({ length: params.workers }, () => 0),
  );
  const jobs: Job[] = [];
  let snapshot = params.backends.map(() => 0);
  let refreshedAt = -Infinity;
  let at = 0;
  for (let id = 0; ; id += 1) {
    at += (-Math.log(1 - arrivals()) / params.rate) * 1000;
    if (at > params.durationMs) break;
    const live = inFlightAt(jobs, count, at);
    if (params.staleMs > 0 && at - refreshedAt >= params.staleMs) {
      snapshot = live;
      refreshedAt = Math.floor(at / params.staleMs) * params.staleMs;
    }
    const seen = params.staleMs > 0 ? snapshot : live;
    const backend =
      params.policy === "round-robin"
        ? nextRoundRobin()
        : params.policy === "least-request"
          ? leastRequest(seen, random)
          : params.policy === "two-choices"
            ? powerOfTwo(seen, random)
            : randomPick(count, random);
    const workers = free[backend] ?? [];
    const slot = workers.indexOf(Math.min(...workers));
    const start = Math.max(at, workers[slot] ?? 0);
    const finish = start + (params.backends[backend]?.serviceMs ?? 0);
    workers[slot] = finish;
    jobs.push({ id, backend, at: Math.round(at * 10) / 10, finish: Math.round(finish * 10) / 10 });
  }
  return { params, jobs, endMs: Math.max(params.durationMs, ...jobs.map((job) => job.finish)) };
}

/** Requests running or queued on each backend at `ms`. */
export function inFlightAt(jobs: readonly Job[], count: number, ms: number): number[] {
  const out = Array.from({ length: count }, () => 0);
  for (const job of jobs)
    if (job.at <= ms && ms < job.finish) out[job.backend] = (out[job.backend] ?? 0) + 1;
  return out;
}

/** The q-th percentile (0 to 1) of request latency, nearest rank. */
export function percentile(jobs: readonly Job[], q: number): number {
  const sorted = jobs.map((job) => job.finish - job.at).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  return Math.round(sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? 0);
}

/** Requests each backend received. */
export function shares(run: Run): number[] {
  const out = run.params.backends.map(() => 0);
  for (const job of run.jobs) out[job.backend] = (out[job.backend] ?? 0) + 1;
  return out;
}

/** The most requests one backend held in flight at any arrival. */
export function peakInFlight(run: Run): number[] {
  const out = run.params.backends.map(() => 0);
  for (const job of run.jobs) {
    const now = inFlightAt(run.jobs, out.length, job.at);
    now.forEach((value, index) => {
      out[index] = Math.max(out[index] ?? 0, value);
    });
  }
  return out;
}

/**
 * Hashing keys to backends a to d, then a to e: for each key whether it moved, with hash mod n
 * and with a hash ring of 160 points per backend (the TypeScript example's HashRing).
 */
export function remap(keyCount: number) {
  const keys = Array.from({ length: keyCount }, (_, i) => `k${i}`);
  const four = ["a", "b", "c", "d"];
  const five = [...four, "e"];
  const ringBefore = new HashRing(four);
  const ringAfter = new HashRing(five);
  return {
    modulo: keys.map((key) => moduloPick(key, four) !== moduloPick(key, five)),
    ring: keys.map((key) => ringBefore.pick(key) !== ringAfter.pick(key)),
  };
}

export const EQUAL: readonly BackendSpec[] = [
  { name: "a", serviceMs: 10 },
  { name: "b", serviceMs: 10 },
  { name: "c", serviceMs: 10 },
  { name: "d", serviceMs: 10 },
];

/** The recorded runs' backends: d four times slower. */
export const ONE_SLOW: readonly BackendSpec[] = [
  { name: "a", serviceMs: 10 },
  { name: "b", serviceMs: 10 },
  { name: "c", serviceMs: 10 },
  { name: "d", serviceMs: 40 },
];

export const BASE_PARAMS: SimulationParams = {
  policy: "round-robin",
  backends: ONE_SLOW,
  workers: 2,
  rate: 180,
  durationMs: 3_000,
  staleMs: 0,
};

export const THUMBNAIL_SCENARIO = {
  roundRobin: BASE_PARAMS,
  twoChoices: { ...BASE_PARAMS, policy: "two-choices" },
  seed: 1,
} as const satisfies {
  roundRobin: SimulationParams;
  twoChoices: SimulationParams;
  seed: number;
};
