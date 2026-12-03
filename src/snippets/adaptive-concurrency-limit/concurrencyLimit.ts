/**
 * Adaptive concurrency limits after Netflix concurrency-limits (sources in
 * research/claims/adaptive-concurrency-limit.tsv).
 *
 * ConcurrencyLimiter caps the requests in flight. A request goes in while inflight < limit and is
 * rejected at once otherwise; when it finishes, its latency (rtt) and the inflight count it saw
 * on the way in go to the limit algorithm, which moves the limit.
 *
 * AimdLimit follows AIMDLimit (loss based), once per finished request:
 *   dropped, or rtt > timeout  : limit = floor(limit * backoffRatio)
 *   else if inflight * 2 >= limit: limit = limit + 1
 *   clamped to [minLimit, maxLimit].
 *
 * GradientLimit follows the formula in Netflix's "Performance Under Load" post and the probe of
 * GradientLimit (latency based), once per window of windowMs like WindowedLimit:
 *   sampleRtt = average rtt in the window; minRtt = lowest sampleRtt since the last probe
 *   gradient  = clamp(rttTolerance * minRtt / sampleRtt, 0.5, 1)
 *   limit     = limit * gradient + queueSize,  queueSize = max(4, floor(sqrt(limit)))
 *   clamped to [minLimit, maxConcurrency]; no growth while inflight < limit / 2 (app limited).
 *   Every probeInterval windows: forget minRtt and drop the limit to max(minLimit, queueSize),
 *   so minRtt is measured again under little load.
 * Simplified from the library: no smoothing, a fixed probe interval with no random part, and a
 * window that closes on the first sample after windowMs.
 *
 * Time is passed in (ms), so a simulation and a test can step the limiter.
 */

export interface Sample {
  /** Latency of the finished request. */
  readonly rttMs: number;
  /** Requests in flight when this one went in, itself included. */
  readonly inflight: number;
  /** The call failed in a way that means overload (a timeout, a 503). */
  readonly didDrop: boolean;
}

export interface LimitAlgorithm {
  /** The current limit; the limiter admits floor(limit) requests at once. */
  readonly limit: number;
  onSample(sample: Sample, nowMs: number): void;
}

/** A limit that never moves: the value a load test found. */
export class FixedLimit implements LimitAlgorithm {
  constructor(readonly limit: number) {}
  onSample(): void {}
}

export interface AimdConfig {
  readonly initialLimit: number;
  /** AIMDLimit default 20. */
  readonly minLimit: number;
  /** AIMDLimit default 200. */
  readonly maxLimit: number;
  /** In [0.5, 1); AIMDLimit default 0.9. */
  readonly backoffRatio: number;
  /** A request slower than this counts as a drop; AIMDLimit default 5 s. */
  readonly timeoutMs: number;
}

export class AimdLimit implements LimitAlgorithm {
  limit: number;

  constructor(readonly config: AimdConfig) {
    this.limit = config.initialLimit;
  }

  onSample({ rttMs, inflight, didDrop }: Sample): void {
    const { backoffRatio, timeoutMs, minLimit, maxLimit } = this.config;
    let next = this.limit;
    if (didDrop || rttMs > timeoutMs) next = Math.floor(next * backoffRatio);
    else if (inflight * 2 >= next) next += 1;
    this.limit = Math.min(maxLimit, Math.max(minLimit, next));
  }
}

export interface GradientConfig {
  readonly initialLimit: number;
  readonly minLimit: number;
  readonly maxConcurrency: number;
  /** Latency up to rttTolerance x minRtt still counts as no queue (GradientLimit default 2.0). */
  readonly rttTolerance: number;
  /** Length of one sampling window. */
  readonly windowMs: number;
  /** Measure minRtt again every this many windows; omit to never forget it. */
  readonly probeInterval?: number;
}

/** GradientLimit's default queueSize: the square root of the limit, at least 4. */
export function queueSize(limit: number): number {
  return Math.max(4, Math.floor(Math.sqrt(limit)));
}

export class GradientLimit implements LimitAlgorithm {
  limit: number;
  /** Lowest window latency since the last probe; 0 until one window has closed. */
  minRttMs = 0;
  /** Latency of the last closed window. */
  sampleRttMs = 0;
  private windowEnd: number | undefined;
  private rttSum = 0;
  private count = 0;
  private maxInflight = 0;
  private dropped = false;
  private windows = 0;

  constructor(readonly config: GradientConfig) {
    this.limit = config.initialLimit;
  }

  onSample({ rttMs, inflight, didDrop }: Sample, nowMs: number): void {
    this.windowEnd ??= nowMs + this.config.windowMs;
    this.rttSum += rttMs;
    this.count += 1;
    this.maxInflight = Math.max(this.maxInflight, inflight);
    this.dropped ||= didDrop;
    if (nowMs < this.windowEnd) return;
    this.update(this.rttSum / this.count, this.maxInflight, this.dropped);
    this.windowEnd = nowMs + this.config.windowMs;
    this.rttSum = 0;
    this.count = 0;
    this.maxInflight = 0;
    this.dropped = false;
  }

  private update(sampleRtt: number, inflight: number, didDrop: boolean): void {
    const { minLimit, maxConcurrency, rttTolerance, probeInterval } = this.config;
    this.sampleRttMs = sampleRtt;
    this.windows += 1;
    if (probeInterval !== undefined && this.windows % probeInterval === 0) {
      this.minRttMs = 0;
      this.limit = Math.max(minLimit, queueSize(this.limit));
      return;
    }
    if (this.minRttMs === 0 || sampleRtt < this.minRttMs) this.minRttMs = sampleRtt;
    if (!didDrop && inflight < this.limit / 2) return;
    const gradient = Math.max(0.5, Math.min(1, (rttTolerance * this.minRttMs) / sampleRtt));
    const next = didDrop ? this.limit * 0.9 : this.limit * gradient + queueSize(this.limit);
    this.limit = Math.min(maxConcurrency, Math.max(minLimit, next));
  }
}

/** Proof of admission: hand it back to release. */
export interface Ticket {
  readonly startMs: number;
  readonly inflight: number;
}

export class ConcurrencyLimiter {
  inflight = 0;

  constructor(readonly algorithm: LimitAlgorithm) {}

  /** Requests admitted at once right now. */
  get limit(): number {
    return Math.floor(this.algorithm.limit);
  }

  /** A ticket if the request may go in, undefined if it must be rejected (429 or 503). */
  tryAcquire(nowMs: number): Ticket | undefined {
    if (this.inflight >= this.limit) return undefined;
    this.inflight += 1;
    return { startMs: nowMs, inflight: this.inflight };
  }

  /** The request finished; `didDrop` when it timed out or the callee said it was overloaded. */
  release(ticket: Ticket, nowMs: number, didDrop = false): void {
    this.inflight -= 1;
    this.algorithm.onSample(
      { rttMs: nowMs - ticket.startMs, inflight: ticket.inflight, didDrop },
      nowMs,
    );
  }
}
