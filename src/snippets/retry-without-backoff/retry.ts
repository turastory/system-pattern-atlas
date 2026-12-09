/**
 * Runs many clients against one server that fails for a while, once with clients that retry right
 * away or after a fixed wait, and once with clients that back off exponentially with jitter. Time
 * moves in 10 ms ticks on a virtual clock, and the only randomness is a seeded generator for
 * jitter, so a seed gives the same run every time. Same model as retry.go in this folder.
 *
 * The server serves capacityPerTick attempts per tick from a FIFO queue of at most queueLimit
 * attempts and rejects the rest at once. A client stops waiting for an attempt after
 * attemptTimeoutMs; the server still serves that attempt later, and that work is wasted. During
 * the outage the server rejects every attempt and its queue is empty.
 *
 * Backoff and jitter: Marc Brooker, "Timeouts, retries, and backoff with jitter", Amazon Builders'
 * Library: https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter
 */

/** mulberry32, a small seeded generator (the same as retry.go). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TICK_MS = 10;

/**
 * How a client waits before it sends a failed request again: on the next tick, always baseMs,
 * min(capMs, baseMs * 2^retry) for every client alike, or a random share of that.
 */
export type Strategy = "immediate" | "fixed" | "exponential" | "full-jitter";

export interface Policy {
  readonly strategy: Strategy;
  readonly baseMs?: number;
  readonly capMs?: number;
  /**
   * A retry token bucket shared by all clients, with the AWS SDK standard-mode numbers: it starts
   * full at quotaTokens, a retry costs retryCost, a success after a retry gives that cost back and
   * a first-try success gives back 1. A request that would retry with too few tokens fails at
   * once. No quotaTokens means no quota.
   */
  readonly quotaTokens?: number;
  readonly retryCost?: number;
}

export interface Config {
  readonly seed: number;
  readonly durationMs: number;
  readonly arrivalsPerTick: number;
  readonly capacityPerTick: number;
  readonly queueLimit: number;
  readonly attemptTimeoutMs: number;
  readonly deadlineMs: number;
  readonly outageStartMs: number;
  readonly outageEndMs: number;
  readonly windowMs: number;
}

/** What happened in one window of windowMs. */
export interface Window {
  readonly startMs: number;
  readonly arrivals: number;
  readonly attempts: number;
  readonly successes: number;
  readonly wasted: number;
  readonly rejected: number;
  readonly pending: number;
  readonly queue: number;
}

export interface Report {
  readonly requests: number;
  readonly succeeded: number;
  /** Past deadlineMs. */
  readonly gaveUp: number;
  /** No retry tokens left. */
  readonly refused: number;
  readonly attempts: number;
  readonly wasted: number;
  readonly peakPerSec: number;
  /** From then on the backlog stayed at its level before the outage; -1 never. */
  readonly recoveredAtMs: number;
  readonly p99Ms: number;
  readonly windows: readonly Window[];
}

interface Request {
  readonly startMs: number;
  retries: number;
  /** Tokens the last retry took. */
  paid: number;
  /** Tick of the next attempt, -1 while an attempt is outstanding. */
  nextMs: number;
  sentMs: number;
  attempt: number;
  done: boolean;
}

/** How long a client waits before retry number `retry` (1 for the first retry). */
export function wait(p: Policy, retry: number, rng: () => number): number {
  if (p.strategy === "immediate") return 0;
  if (p.strategy === "fixed") return p.baseMs ?? 0;
  const ceiling = Math.min(p.capMs ?? Infinity, (p.baseMs ?? 0) * Math.pow(2, retry - 1));
  return p.strategy === "full-jitter" ? rng() * ceiling : ceiling;
}

/** Rounds a time up to the next tick after now. */
function nextTick(nowMs: number, waitMs: number): number {
  const at = nowMs + Math.max(TICK_MS, waitMs);
  return Math.ceil(at / TICK_MS) * TICK_MS;
}

/** Plays the whole run and reports it. */
export function run(c: Config, p: Policy): Report {
  const rng = createRng(c.seed);
  const quota = p.quotaTokens ?? 0;
  const cost = p.retryCost ?? 0;
  let reqs: Request[] = [];
  let queue: { req: Request; attempt: number }[] = [];
  let head = 0;
  let nextId = 0;
  let tokens = quota;
  let prePending = 0;
  const latencies: number[] = [];
  const windows: Window[] = [];
  const r = {
    requests: 0,
    succeeded: 0,
    gaveUp: 0,
    refused: 0,
    attempts: 0,
    wasted: 0,
    peakPerSec: 0,
    recoveredAtMs: -1,
  };
  let w = { arrivals: 0, attempts: 0, successes: 0, wasted: 0, rejected: 0, startMs: 0 };

  const fail = (q: Request, now: number) => {
    if (quota > 0) {
      if (tokens < cost) {
        q.done = true;
        r.refused++;
        return;
      }
      tokens -= cost;
      q.paid = cost;
    }
    q.retries++;
    q.nextMs = nextTick(now, wait(p, q.retries, rng));
  };

  for (let now = 0; now < c.durationMs; now += TICK_MS) {
    if (now % c.windowMs === 0)
      w = { arrivals: 0, attempts: 0, successes: 0, wasted: 0, rejected: 0, startMs: now };
    const down = now >= c.outageStartMs && now < c.outageEndMs;
    if (down) {
      queue = [];
      head = 0;
    }
    // New requests, then attempts that are due, in order of arrival.
    for (let i = 0; i < c.arrivalsPerTick; i++) {
      reqs.push({
        startMs: now,
        retries: 0,
        paid: 0,
        nextMs: now,
        sentMs: 0,
        attempt: 0,
        done: false,
      });
      r.requests++;
      w.arrivals++;
    }
    const live: Request[] = [];
    for (const q of reqs) {
      if (q.done) continue;
      if (now - q.startMs >= c.deadlineMs) {
        q.done = true;
        r.gaveUp++;
        continue;
      }
      live.push(q);
      if (q.nextMs !== now) continue;
      r.attempts++;
      w.attempts++;
      nextId++;
      q.attempt = nextId;
      q.sentMs = now;
      q.nextMs = -1;
      if (down || queue.length - head >= c.queueLimit) {
        w.rejected++;
        fail(q, now);
        continue;
      }
      queue.push({ req: q, attempt: nextId });
    }
    reqs = live;
    // The server serves the head of its queue.
    for (let served = 0; served < c.capacityPerTick && head < queue.length; served++) {
      const item = queue[head++]!;
      const q = item.req;
      if (q.done || q.nextMs !== -1 || q.attempt !== item.attempt) {
        r.wasted++;
        w.wasted++;
        continue;
      }
      q.done = true;
      if (quota > 0) tokens = Math.min(quota, tokens + Math.max(q.paid, 1));
      r.succeeded++;
      w.successes++;
      latencies.push(now + TICK_MS - q.startMs);
    }
    if (head > 4096) {
      queue = queue.slice(head);
      head = 0;
    }
    // Clients stop waiting for attempts that took too long.
    let pending = 0;
    for (const q of reqs) {
      if (!q.done && q.nextMs === -1 && now + TICK_MS - q.sentMs >= c.attemptTimeoutMs)
        fail(q, now);
      if (!q.done) pending++;
    }
    if (now < c.outageStartMs && pending > prePending) prePending = pending;
    if (now >= c.outageEndMs - TICK_MS) {
      if (pending > prePending) r.recoveredAtMs = -1;
      else if (r.recoveredAtMs < 0) r.recoveredAtMs = now + TICK_MS;
    }
    if ((now + TICK_MS) % c.windowMs === 0) {
      windows.push({ ...w, pending, queue: queue.length - head });
      r.peakPerSec = Math.max(r.peakPerSec, Math.trunc((w.attempts * 1000) / c.windowMs));
    }
  }
  return { ...r, p99Ms: percentile(latencies, 0.99), windows };
}

/** Nearest-rank percentile. */
function percentile(xs: readonly number[], p: number): number {
  if (xs.length === 0) return 0;
  const s = xs.toSorted((a, b) => a - b);
  return s[Math.max(Math.ceil(p * s.length) - 1, 0)]!;
}

/**
 * The load of the recorded runs: 300 requests a second against a server that serves 1,000 a
 * second, a one-second outage from 1 s, 10 s in all.
 */
export const BASE: Config = {
  seed: 1,
  durationMs: 10_000,
  arrivalsPerTick: 3,
  capacityPerTick: 10,
  queueLimit: 200,
  attemptTimeoutMs: 100,
  deadlineMs: 5_000,
  outageStartMs: 1_000,
  outageEndMs: 2_000,
  windowMs: 100,
};

export const RETRY_NOW: Policy = { strategy: "immediate" };
export const RETRY_FIXED: Policy = { strategy: "fixed", baseMs: 100 };
export const RETRY_JITTER: Policy = { strategy: "full-jitter", baseMs: 20, capMs: 1_000 };
/** RETRY_JITTER with the AWS SDK standard-mode retry quota. */
export const RETRY_QUOTA: Policy = { ...RETRY_JITTER, quotaTokens: 500, retryCost: 14 };
