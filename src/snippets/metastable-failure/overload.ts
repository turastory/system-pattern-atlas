/**
 * Two ways to weaken the feedback loop that keeps a metastable failure going (sources in
 * research/claims/metastable-failure.tsv):
 *
 * Codel is the overload detector from folly (folly/executors/Codel.cpp), which adapts CoDel to
 * request queues. The server feeds it each request's queueing delay when it takes the request
 * off the queue:
 * - Once per `interval` it decides whether the server is overloaded: the smallest delay seen in
 *   the last interval was above `targetDelay`. A queue that drained even once is not overloaded.
 * - While overloaded, a request that waited more than 2 x targetDelay is dropped ("sloughed")
 *   instead of served. Its caller has most likely given up already.
 * - The first request of each interval starts the new minimum and is never dropped. The first
 *   interval starts at construction, as in folly.
 * - folly's setOptions rejects a target delay that is not below the interval; this constructor
 *   does the same.
 *
 * RetryBudget is Envoy's retry budget (circuit_breakers.thresholds.retry_budget, Envoy v1.36.4
 * resource_manager_impl.h): a retry may start while the retries in flight are below
 *   max(floor(budget_percent / 100 * (active + pending requests)), min_retry_concurrency).
 *
 * Time is passed in (ms), so a simulation and a test can step both.
 */

export interface CodelOptions {
  /** folly flag codel_target_delay (default 5 ms). */
  readonly targetDelayMs: number;
  /** folly flag codel_interval (default 100 ms). Must be larger than targetDelayMs. */
  readonly intervalMs: number;
}

export const FOLLY_CODEL_DEFAULTS: CodelOptions = { targetDelayMs: 5, intervalMs: 100 };

export class Codel {
  private minDelayMs = 0;
  private intervalEndMs: number;
  private resetDelay = true;
  private isOverloaded = false;

  constructor(
    private readonly options: CodelOptions,
    nowMs: number,
  ) {
    if (options.intervalMs <= options.targetDelayMs || options.targetDelayMs <= 0)
      throw new RangeError("Codel needs 0 < targetDelayMs < intervalMs");
    this.intervalEndMs = nowMs;
  }

  /** Whether the server is in the overloaded regime decided at the last interval boundary. */
  get overloadedNow(): boolean {
    return this.isOverloaded;
  }

  /** Feeds one request's queueing delay; true means drop this request instead of serving it. */
  shouldDrop(delayMs: number, nowMs: number): boolean {
    if (nowMs > this.intervalEndMs && !this.resetDelay) {
      this.resetDelay = true;
      this.intervalEndMs = nowMs + this.options.intervalMs;
      this.isOverloaded = this.minDelayMs > this.options.targetDelayMs;
    }
    if (this.resetDelay) {
      this.resetDelay = false;
      this.minDelayMs = delayMs;
      return false;
    }
    if (delayMs < this.minDelayMs) this.minDelayMs = delayMs;
    return this.isOverloaded && delayMs > 2 * this.options.targetDelayMs;
  }
}

export interface RetryBudgetOptions {
  /** budget_percent (Envoy default 20). */
  readonly budgetPercent: number;
  /** min_retry_concurrency (Envoy default 3). */
  readonly minRetryConcurrency: number;
}

export const ENVOY_RETRY_BUDGET_DEFAULTS: RetryBudgetOptions = {
  budgetPercent: 20,
  minRetryConcurrency: 3,
};

/** Retries allowed in flight for this many active plus pending requests. */
export function retryBudgetLimit(options: RetryBudgetOptions, activeRequests: number): number {
  return Math.max(
    Math.floor((options.budgetPercent / 100) * activeRequests),
    options.minRetryConcurrency,
  );
}

/** Whether one more retry may start now. */
export function canRetry(
  options: RetryBudgetOptions,
  activeRequests: number,
  activeRetries: number,
): boolean {
  return activeRetries < retryBudgetLimit(options, activeRequests);
}
