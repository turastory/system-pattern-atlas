/**
 * Two ways a server sheds load (sources in research/claims/load-shedding.tsv):
 *
 * GradientController follows Envoy's adaptive_concurrency filter (gradient_controller.cc,
 * v1.36.4). It caps the requests in flight and moves the cap with latency:
 * - A request goes through while in-flight < limit; otherwise it is blocked with 503
 *   (concurrency_limit_exceeded_status) and never reaches the service.
 * - Every concurrency_update_interval the latencies seen in that window are aggregated at
 *   sample_aggregate_percentile into sampleRTT, and
 *     gradient  = clamp((minRTT + minRTT * buffer) / sampleRTT, 0.5, 2.0)
 *     limit     = limit * gradient
 *     new limit = floor(limit + sqrt(limit)), clamped to [min_concurrency, max_concurrency_limit]
 * - minRTT is measured at start and then every `interval` (plus up to `jitter`): the limit is
 *   pinned to min_concurrency until `request_count` requests sent inside that window finish, and
 *   minRTT is their latency at the same percentile. The old limit then comes back.
 * - Five update windows in a row at min_concurrency start a new minRTT measurement at once.
 * Envoy aggregates with an approximate histogram; this code uses exact nearest-rank percentiles.
 *
 * isStale is the queue-age check from the AWS Builders' Library article: when a worker takes a
 * request off the queue, it drops the request if it waited too long for its caller to still care.
 *
 * Time is passed in (ms), so a simulation and a test can step the controller.
 */

export interface GradientControllerConfig {
  /** concurrency_limit_params.concurrency_update_interval (required in Envoy). */
  readonly concurrencyUpdateIntervalMs: number;
  /** concurrency_limit_params.max_concurrency_limit (Envoy default 1000). */
  readonly maxConcurrencyLimit: number;
  /** sample_aggregate_percentile, 0 to 100 (Envoy default 50). */
  readonly sampleAggregatePercentile: number;
  /** min_rtt_calc_params.interval: how often minRTT is measured again. */
  readonly minRttIntervalMs: number;
  /** min_rtt_calc_params.request_count (Envoy default 50). */
  readonly requestCount: number;
  /** min_rtt_calc_params.jitter, percent of interval (Envoy default 15). */
  readonly jitter: number;
  /** min_rtt_calc_params.min_concurrency (Envoy default 3). */
  readonly minConcurrency: number;
  /** min_rtt_calc_params.buffer, percent of minRTT (Envoy default 25). */
  readonly buffer: number;
}

/** The Envoy field each value maps to, for labels. */
export const CONFIG_NAMES = {
  concurrencyUpdateIntervalMs: "concurrency_update_interval",
  maxConcurrencyLimit: "max_concurrency_limit",
  sampleAggregatePercentile: "sample_aggregate_percentile",
  minRttIntervalMs: "interval",
  requestCount: "request_count",
  jitter: "jitter",
  minConcurrency: "min_concurrency",
  buffer: "buffer",
} as const satisfies Record<keyof GradientControllerConfig, string>;

/** Nearest-rank percentile of `values` (0 < p <= 100). */
export function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1]!;
}

export class GradientController {
  private limit: number;
  private outstanding = 0;
  private samples: number[] = [];
  private minRtt = 0;
  private sampleRtt = 0;
  private lastGradient = 1;
  /** Start of the latest minRTT window; samples from requests sent before it are dropped. */
  private minRttEpoch = -Infinity;
  private inMinRttWindow = false;
  private deferredLimit = 0;
  private nextMinRttAt = Infinity;
  private nextUpdateAt: number;
  private consecutiveMin = 0;

  constructor(
    readonly config: GradientControllerConfig,
    now: number,
    private readonly random: () => number = Math.random,
  ) {
    this.limit = config.minConcurrency;
    this.nextUpdateAt = now + config.concurrencyUpdateIntervalMs;
    this.enterMinRttWindow(now);
  }

  get concurrencyLimit(): number {
    return this.limit;
  }

  get inFlight(): number {
    return this.outstanding;
  }

  /** Envoy's min_rtt_msecs, sample_rtt_msecs and gradient gauges (gradient not x1000 here). */
  get gauges() {
    return {
      minRttMs: this.minRtt,
      sampleRttMs: this.sampleRtt,
      gradient: this.lastGradient,
      minRttCalculationActive: this.inMinRttWindow,
    };
  }

  /** Runs the timers that are due. Call it before using the controller at time `now`. */
  advance(now: number): void {
    if (this.nextMinRttAt <= now) this.enterMinRttWindow(this.nextMinRttAt);
    while (this.nextUpdateAt <= now) {
      const at = this.nextUpdateAt;
      this.nextUpdateAt += this.config.concurrencyUpdateIntervalMs;
      // Envoy's sample reset timer gives up during a minRTT window; it is re-armed after it.
      if (this.inMinRttWindow || this.samples.length === 0) continue;
      this.sampleRtt = percentile(this.samples, this.config.sampleAggregatePercentile);
      this.samples = [];
      this.setLimit(this.newLimit(), at);
      if (this.nextMinRttAt <= at) this.enterMinRttWindow(at);
    }
  }

  /** True: forward the request (and later call onComplete or onCancel). False: reply 503. */
  tryAcquire(now: number): boolean {
    this.advance(now);
    if (this.outstanding >= this.limit) return false;
    this.outstanding += 1;
    return true;
  }

  /** The response finished; its latency is a sample unless it was sent before the latest minRTT window. */
  onComplete(sentAt: number, now: number): void {
    this.advance(now);
    this.outstanding -= 1;
    if (sentAt < this.minRttEpoch) return;
    this.samples.push(now - sentAt);
    this.updateMinRtt(now);
  }

  /** The stream ended without a response (the caller went away): no sample. */
  onCancel(now: number): void {
    this.advance(now);
    this.outstanding -= 1;
  }

  private newLimit(): number {
    const { buffer, minConcurrency, maxConcurrencyLimit } = this.config;
    const bufferedMinRtt = this.minRtt + this.minRtt * (buffer / 100);
    this.lastGradient = Math.max(0.5, Math.min(2.0, bufferedMinRtt / this.sampleRtt));
    const limit = this.limit * this.lastGradient;
    const next = Math.floor(limit + Math.sqrt(limit));
    return Math.max(minConcurrency, Math.min(maxConcurrencyLimit, next));
  }

  private enterMinRttWindow(now: number): void {
    if (this.inMinRttWindow) return;
    this.inMinRttWindow = true;
    this.minRttEpoch = now;
    this.deferredLimit = this.limit;
    this.nextMinRttAt = Infinity;
    this.setLimit(this.config.minConcurrency, now);
    this.samples = [];
  }

  private updateMinRtt(now: number): void {
    if (!this.inMinRttWindow || this.samples.length < this.config.requestCount) return;
    this.minRtt = percentile(this.samples, this.config.sampleAggregatePercentile);
    this.samples = [];
    // Envoy restores the limit while still inside the window, so this doesn't count as a min set.
    this.setLimit(this.deferredLimit, now);
    this.inMinRttWindow = false;
    const { minRttIntervalMs, jitter } = this.config;
    const range = Math.ceil(minRttIntervalMs * (jitter / 100));
    this.nextMinRttAt =
      now + minRttIntervalMs + (range > 0 ? Math.floor(this.random() * range) : 0);
    this.nextUpdateAt = now + this.config.concurrencyUpdateIntervalMs;
  }

  private setLimit(next: number, now: number): void {
    const { minConcurrency } = this.config;
    const atMin =
      !this.inMinRttWindow && this.limit === minConcurrency && next === minConcurrency;
    this.consecutiveMin = atMin ? this.consecutiveMin + 1 : 0;
    this.limit = next;
    if (this.consecutiveMin >= 5) this.nextMinRttAt = now;
  }
}

/** Queue-age check: drop a request that waited longer than `maxQueueMs` before a worker took it. */
export function isStale(enqueuedAt: number, now: number, maxQueueMs: number): boolean {
  return now - enqueuedAt > maxQueueMs;
}

export class OverloadedError extends Error {
  readonly status = 503;
  constructor() {
    super("reached concurrency limit");
    this.name = "OverloadedError";
  }
}

/** Wraps a request handler: rejects at once with OverloadedError when over the limit. */
export class AdaptiveConcurrencyLimiter {
  private readonly controller: GradientController;

  constructor(
    config: GradientControllerConfig,
    private readonly now: () => number = Date.now,
  ) {
    this.controller = new GradientController(config, now());
  }

  get concurrencyLimit(): number {
    return this.controller.concurrencyLimit;
  }

  async run<T>(handle: () => Promise<T>): Promise<T> {
    const sentAt = this.now();
    if (!this.controller.tryAcquire(sentAt)) throw new OverloadedError();
    // An error is still a response, so its latency counts, as in Envoy.
    try {
      return await handle();
    } finally {
      this.controller.onComplete(sentAt, this.now());
    }
  }
}
