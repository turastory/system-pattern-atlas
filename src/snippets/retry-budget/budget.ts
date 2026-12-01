/**
 * Two retry budgets behind one interface, so a retry loop can use either.
 *
 * TokenRetryThrottle follows gRPC retryThrottling (gRFC A6, grpc-go clientconn.go
 * retryThrottler):
 * - tokens start at maxTokens and stay between 0 and maxTokens;
 * - every failed attempt takes 1 token, even the last attempt of a call; only failures with a
 *   retryable status count, not e.g. INVALID_ARGUMENT;
 * - every successful call adds tokenRatio (A6 ignores decimals beyond 3; grpc-go v1.85.0 uses
 *   the value as written, so write at most 3);
 * - a retry may go out only while tokens > maxTokens / 2.
 * It reacts to the failure ratio: with tokenRatio 0.1, retries stop once more than about 1 in 11
 * attempts fails, however much load that is.
 *
 * RatioRetryBudget follows Finagle's RetryBudget (TokenRetryBudget over a leaky TokenBucket):
 * - every call deposits, as RetryFilter does (RequeueFilter deposits only on successful
 *   responses); every retry withdraws 1 / percentCanRetry deposits' worth;
 * - deposits and withdrawals expire after about ttl (kept in 10 slices of ttl / 10);
 * - a reserve of minRetriesPerSec * ttl retries is always added, for new or quiet clients.
 * It caps retries as a share of calls: about percentCanRetry of the calls in the last ttl plus
 * the reserve, whatever the failure ratio.
 *
 * Make one budget per downstream service and share it across all calls to that service.
 */
export interface RetryBudget {
  /** A call starts (its first attempt, not a retry). */
  onCall(): void;
  /** An attempt succeeded, so its call succeeded. */
  onSuccess(): void;
  /**
   * An attempt failed with a retryable error. `attemptsLeft` says whether the retry policy would
   * retry it. Returns whether the retry may go out.
   */
  onFailure(attemptsLeft: boolean): boolean;
  /** Retries the budget would allow right now, for display. */
  readonly retriesAvailable: number;
}

export interface TokenThrottleConfig {
  /** retryThrottling `maxTokens`: an integer in (0, 1000] per gRFC A6. */
  readonly maxTokens: number;
  /** retryThrottling `tokenRatio`: tokens a successful call adds, above 0. */
  readonly tokenRatio: number;
}

export class TokenRetryThrottle implements RetryBudget {
  readonly maxTokens: number;
  readonly tokenRatio: number;
  private count: number;

  constructor({ maxTokens, tokenRatio }: TokenThrottleConfig) {
    this.maxTokens = maxTokens;
    this.tokenRatio = Math.floor(tokenRatio * 1000) / 1000;
    this.count = maxTokens;
  }

  get tokens(): number {
    return this.count;
  }

  /** Retries stop when tokens are at or below this. */
  get threshold(): number {
    return this.maxTokens / 2;
  }

  get retriesAvailable(): number {
    return Math.max(0, Math.ceil(this.count - this.threshold) - 1);
  }

  onCall(): void {}

  onSuccess(): void {
    this.count = Math.min(this.maxTokens, this.count + this.tokenRatio);
  }

  onFailure(attemptsLeft: boolean): boolean {
    this.count = Math.max(0, this.count - 1);
    return attemptsLeft && this.count > this.threshold;
  }
}

export interface RatioBudgetConfig {
  /** Finagle `ttl`: how long deposits count, 1 to 60 s. */
  readonly ttlMs: number;
  /** Finagle `minRetriesPerSec`: retries allowed on top of the ratio. */
  readonly minRetriesPerSec: number;
  /** Finagle `percentCanRetry`: retries per call, e.g. 0.2 for 20%. */
  readonly percentCanRetry: number;
}

const SCALE = 1000;
const SLICES = 10;

export class RatioRetryBudget implements RetryBudget {
  private readonly deposit: number;
  private readonly withdrawal: number;
  private readonly reserve: number;
  private readonly sliceMs: number;
  /** Sums per time slice, newest last; together they cover about ttl. */
  private readonly slices: { start: number; sum: number }[] = [];

  constructor(
    readonly config: RatioBudgetConfig,
    private readonly now: () => number = Date.now,
  ) {
    this.deposit = config.percentCanRetry === 0 ? 0 : SCALE;
    this.withdrawal = config.percentCanRetry === 0 ? 1 : Math.floor(SCALE / config.percentCanRetry);
    this.reserve = config.minRetriesPerSec * Math.floor(config.ttlMs / 1000) * this.withdrawal;
    this.sliceMs = config.ttlMs / SLICES;
  }

  private add(amount: number): void {
    const start = Math.floor(this.now() / this.sliceMs) * this.sliceMs;
    const last = this.slices.at(-1);
    if (last && last.start === start) last.sum += amount;
    else this.slices.push({ start, sum: amount });
  }

  private count(): number {
    const oldest =
      Math.floor(this.now() / this.sliceMs) * this.sliceMs - (SLICES - 1) * this.sliceMs;
    while (this.slices.length > 0 && (this.slices[0]?.start ?? 0) < oldest) this.slices.shift();
    return this.slices.reduce((sum, slice) => sum + slice.sum, this.reserve);
  }

  get retriesAvailable(): number {
    return Math.max(0, Math.floor(this.count() / this.withdrawal));
  }

  onCall(): void {
    this.add(this.deposit);
  }

  onSuccess(): void {}

  onFailure(attemptsLeft: boolean): boolean {
    if (!attemptsLeft || this.count() < this.withdrawal) return false;
    this.add(-this.withdrawal);
    return true;
  }
}

export interface RetryOptions {
  /** Attempts per call including the first. */
  readonly maxAttempts: number;
  readonly budget: RetryBudget;
  /** Only failures where another try can succeed, e.g. gRPC UNAVAILABLE or HTTP 503. */
  readonly isRetryable: (error: unknown) => boolean;
  /** Wait before retry `retry` (1 = first). Add backoff with jitter here. */
  readonly delayMs?: (retry: number) => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `call`, retrying retryable failures while attempts and the budget allow. */
export async function callWithBudget<T>(
  call: (attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const { maxAttempts, budget, isRetryable, delayMs = () => 0, sleep = wait } = options;
  budget.onCall();
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await call(attempt);
      budget.onSuccess();
      return result;
    } catch (error) {
      if (!isRetryable(error)) throw error;
      if (!budget.onFailure(attempt < maxAttempts)) throw error;
      await sleep(delayMs(attempt));
    }
  }
}
