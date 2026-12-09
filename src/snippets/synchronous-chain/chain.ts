/**
 * Sends requests through k services that each answer with availability a and a seeded latency,
 * in three shapes: a synchronous chain (each service calls the next and waits), a parallel
 * fan-out (the entry service calls the other k-1 at once and waits for all), and asynchronous
 * messaging (the entry service publishes to a broker and answers; consumers do the rest later and
 * retry a failed step). Every hop draws three numbers from one generator, so a seed gives the same
 * run every time. Same model as chain.go in this folder.
 *
 * Synchronous chains as an antipattern: Microsoft, .NET Microservices Architecture,
 * "Communication in a microservice architecture":
 * https://learn.microsoft.com/en-us/dotnet/architecture/microservices/architect-microservice-container-applications/communication-in-microservice-architecture
 */

export interface Service {
  /** Share of calls that succeed. */
  readonly availability: number;
  /** Own work per call. */
  readonly baseMs: number;
  /** Extra latency, uniform in [0, jitterMs). */
  readonly jitterMs: number;
  /** Share of calls that are slow. */
  readonly slowRate: number;
  /** Extra latency of a slow call. */
  readonly slowMs: number;
}

export interface Hop {
  readonly ok: boolean;
  readonly ms: number;
}

/** One call to one service: success, then jitter, then whether it is slow. */
export function callService(s: Service, rng: () => number): Hop {
  const ok = rng() < s.availability;
  let ms = s.baseMs + rng() * s.jitterMs;
  if (rng() < s.slowRate) ms += s.slowMs;
  return { ok, ms };
}

/** chain: 1 calls 2, 2 calls 3, ... and each waits. fanout: 1 calls 2..k at once. async: 1 publishes and answers. */
export type Shape = "chain" | "fanout" | "async";

export interface RequestResult {
  readonly ok: boolean;
  readonly ms: number;
  /** async: how long after the answer the last consumer finished, retries included. */
  readonly lagMs: number;
  /** async: consumer steps tried again. */
  readonly retries: number;
  /** Every hop drawn, in order, for drawing a request. */
  readonly hops: readonly Hop[];
}

/** Sends one request through k services. A failed consumer step in async is tried again after retryDelayMs. */
export function request(
  s: Service,
  rng: () => number,
  shape: Shape,
  k: number,
  retryDelayMs: number,
): RequestResult {
  const hops: Hop[] = [];
  const call = () => {
    const h = callService(s, rng);
    hops.push(h);
    return h;
  };
  if (shape === "fanout") {
    const entry = call();
    let ok = entry.ok;
    let slowest = 0;
    for (let i = 0; i < k - 1; i++) {
      const h = call();
      ok = ok && h.ok;
      slowest = Math.max(slowest, h.ms);
    }
    return { ok, ms: entry.ms + slowest, lagMs: 0, retries: 0, hops };
  }
  if (shape === "async") {
    const entry = call();
    const broker = call();
    const ok = entry.ok && broker.ok;
    let lagMs = 0;
    let retries = 0;
    if (ok) {
      for (let i = 0; i < k - 1; i++) {
        for (;;) {
          const h = call();
          lagMs += h.ms;
          if (h.ok) break;
          lagMs += retryDelayMs;
          retries++;
        }
      }
    }
    return { ok, ms: entry.ms + broker.ms, lagMs, retries, hops };
  }
  let ok = true;
  let ms = 0;
  for (let i = 0; i < k; i++) {
    const h = call();
    if (ok) {
      // A failed hop answers at once; later hops never run.
      ms += h.ms;
      ok = h.ok;
    }
  }
  return { ok, ms, lagMs: 0, retries: 0, hops };
}

export interface Report {
  readonly requests: number;
  readonly ok: number;
  /** Of successful requests. */
  readonly p50Ms: number;
  readonly p99Ms: number;
  /** async only. */
  readonly lagP50Ms: number;
  readonly lagP99Ms: number;
  readonly retried: number;
  readonly maxLagMs: number;
}

/** Sends `requests` requests one after another from one generator. */
export function run(
  s: Service,
  rng: () => number,
  shape: Shape,
  k: number,
  requests: number,
  retryDelayMs: number,
): Report {
  const ms: number[] = [];
  const lag: number[] = [];
  let retried = 0;
  for (let i = 0; i < requests; i++) {
    const r = request(s, rng, shape, k, retryDelayMs);
    if (!r.ok) continue;
    ms.push(r.ms);
    lag.push(r.lagMs);
    if (r.retries > 0) retried++;
  }
  const isAsync = shape === "async";
  return {
    requests,
    ok: ms.length,
    p50Ms: percentile(ms, 0.5),
    p99Ms: percentile(ms, 0.99),
    lagP50Ms: isAsync ? percentile(lag, 0.5) : 0,
    lagP99Ms: isAsync ? percentile(lag, 0.99) : 0,
    retried,
    maxLagMs: isAsync ? percentile(lag, 1) : 0,
  };
}

/** Nearest-rank percentile of `values` (0 for none). */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  const rank = Math.ceil(p * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(rank, sorted.length - 1))]!;
}
