/**
 * Calls a payment server over a seeded fake network, once with a client written as if the network
 * were reliable and latency were zero, and once with a client that has a timeout, retries with
 * exponential backoff and an idempotency key. Calls run one after another on a virtual clock in
 * milliseconds, so a seed gives the same run every time. Same model as client.go in this folder.
 *
 * The fallacies: Arnon Rotem-Gal-Oz, "Fallacies of Distributed Computing Explained":
 * https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf
 */

export interface NetworkConfig {
  /** Share of messages dropped, in each direction. */
  readonly lossRate: number;
  /** Base one-way latency. */
  readonly oneWayMs: number;
  /** Extra latency, uniform in [0, jitterMs). */
  readonly jitterMs: number;
  /** Bandwidth; 0 means unlimited. */
  readonly bytesPerMs: number;
}

/** Drops and delays messages. Every message draws two numbers: loss, then jitter. */
export class Network {
  constructor(
    private readonly config: NetworkConfig,
    private readonly rng: () => number,
  ) {}

  /** Whether a message of `bytes` arrives, and how long it takes. */
  send(bytes: number): { readonly arrived: boolean; readonly ms: number } {
    const { lossRate, oneWayMs, jitterMs, bytesPerMs } = this.config;
    const lost = this.rng() < lossRate;
    let ms = oneWayMs + this.rng() * jitterMs;
    if (bytesPerMs > 0) ms += bytes / bytesPerMs;
    return { arrived: !lost, ms };
  }
}

/** Charges a card once per request, or once per idempotency key when the request has one. */
export class Server {
  charges = 0;
  private readonly seen = new Set<string>();

  charge(key: string): void {
    if (key !== "") {
      if (this.seen.has(key)) return; // the stored result is returned, nothing is charged again
      this.seen.add(key);
    }
    this.charges += 1;
  }
}

/** How the client waits and retries. NAIVE waits forever and never retries. */
export interface Policy {
  /** 0: wait forever for a reply. */
  readonly attemptTimeoutMs: number;
  /** Including the first attempt. */
  readonly maxAttempts: number;
  readonly initialBackoffMs: number;
  readonly maxBackoffMs: number;
  readonly backoffMultiplier: number;
  /** Across all attempts; 0: none. */
  readonly deadlineMs: number;
  readonly useIdempotencyKey: boolean;
}

export const NAIVE: Policy = {
  attemptTimeoutMs: 0,
  maxAttempts: 0,
  initialBackoffMs: 0,
  maxBackoffMs: 0,
  backoffMultiplier: 0,
  deadlineMs: 0,
  useIdempotencyKey: false,
};

export const REQUEST_BYTES = 200;
export const RESPONSE_BYTES = 200;

/** OK, "hung" (no reply and no timeout: the caller waits forever) or "failed" (gave up). */
export type Outcome = "ok" | "hung" | "failed";

/** One message of a call, for drawing it. */
export interface Attempt {
  readonly requestArrived: boolean;
  readonly replyArrived: boolean;
  readonly startMs: number;
  readonly requestMs: number;
  /** 0 when the request was lost and no reply was sent. */
  readonly replyMs: number;
  /** The server charged the card for this attempt. */
  readonly charged: boolean;
}

export interface CallResult {
  readonly outcome: Outcome;
  readonly attempts: readonly Attempt[];
  readonly ms: number;
  readonly charged: number;
}

/** Makes charge call `id` and returns what happened. */
export function call(net: Network, srv: Server, p: Policy, id: number): CallResult {
  const key = p.useIdempotencyKey ? `charge-${id}` : "";
  const before = srv.charges;
  const attempts: Attempt[] = [];
  let elapsed = 0;
  let backoff = p.initialBackoffMs;
  for (let attempt = 1; ; attempt += 1) {
    const req = net.send(REQUEST_BYTES);
    let reply = { arrived: false, ms: 0 };
    const chargesBefore = srv.charges;
    if (req.arrived) {
      srv.charge(key);
      reply = net.send(RESPONSE_BYTES);
    }
    const rtt = req.ms + reply.ms;
    attempts.push({
      requestArrived: req.arrived,
      replyArrived: reply.arrived,
      startMs: elapsed,
      requestMs: req.ms,
      replyMs: reply.ms,
      charged: srv.charges > chargesBefore,
    });
    const charged = () => srv.charges - before;
    if (req.arrived && reply.arrived && (p.attemptTimeoutMs === 0 || rtt <= p.attemptTimeoutMs))
      return { outcome: "ok", attempts, ms: elapsed + rtt, charged: charged() };
    if (p.attemptTimeoutMs === 0)
      return { outcome: "hung", attempts, ms: elapsed, charged: charged() };
    elapsed += p.attemptTimeoutMs;
    if (attempt >= p.maxAttempts || (p.deadlineMs > 0 && elapsed + backoff >= p.deadlineMs))
      return { outcome: "failed", attempts, ms: elapsed, charged: charged() };
    elapsed += backoff;
    backoff = Math.min(backoff * p.backoffMultiplier, p.maxBackoffMs);
  }
}

export interface Report {
  readonly calls: number;
  readonly ok: number;
  readonly hung: number;
  readonly failed: number;
  readonly attempts: number;
  readonly charges: number;
  /** Charges beyond the first for the same call. */
  readonly duplicates: number;
  /** Calls that charged the card but did not return OK. */
  readonly chargedNotOk: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  readonly maxMs: number;
}

/** Makes `calls` charge calls one after another. */
export function run(net: Network, p: Policy, calls: number): Report {
  const srv = new Server();
  let ok = 0;
  let hung = 0;
  let failed = 0;
  let attempts = 0;
  let duplicates = 0;
  let chargedNotOk = 0;
  const okMs: number[] = [];
  for (let id = 0; id < calls; id += 1) {
    const c = call(net, srv, p, id);
    attempts += c.attempts.length;
    if (c.outcome === "ok") {
      ok += 1;
      okMs.push(c.ms);
    } else if (c.outcome === "hung") hung += 1;
    else failed += 1;
    if (c.charged > 1) duplicates += c.charged - 1;
    if (c.charged > 0 && c.outcome !== "ok") chargedNotOk += 1;
  }
  return {
    calls,
    ok,
    hung,
    failed,
    attempts,
    charges: srv.charges,
    duplicates,
    chargedNotOk,
    p50Ms: percentile(okMs, 0.5),
    p99Ms: percentile(okMs, 0.99),
    maxMs: percentile(okMs, 1),
  };
}

/** Nearest-rank percentile of `values` (0 for none). */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  const rank = Math.ceil(p * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(rank, sorted.length - 1))]!;
}

/**
 * How long it takes to fetch items in `calls` calls of `perCall` items each, over a network that
 * loses nothing: every call pays one round trip plus its bytes over the bandwidth.
 */
export function fetchMs(net: Network, calls: number, perCall: number, itemBytes: number): number {
  let total = 0;
  for (let i = 0; i < calls; i += 1) {
    total += net.send(REQUEST_BYTES).ms + net.send(perCall * itemBytes).ms;
  }
  return total;
}
