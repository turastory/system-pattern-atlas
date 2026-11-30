/**
 * A retry helper that keeps retries from multiplying load on a failing dependency:
 * - At most `maxAttempts` attempts per call, the first one included (gRPC retryPolicy's meaning).
 * - Capped exponential backoff with full jitter: the n-th retry waits
 *   random(0, min(initialBackoffMs * backoffMultiplier^(n-1), maxBackoffMs)).
 *   ("Full Jitter" in the AWS Architecture Blog. gRPC's own retry instead multiplies
 *   that cap by random(0.8, 1.2).)
 * - A retry budget with the rules of gRPC retryThrottling (gRFC A6, grpc-go's retryThrottler):
 *   tokens start at maxTokens; every failed attempt takes 1 token (never below 0), every
 *   successful call adds tokenRatio (never above maxTokens). A retry is allowed only while the
 *   tokens left after taking one are above maxTokens / 2.
 * Use one RetryThrottle per downstream service and share it across all calls to that service.
 */
export interface RetryPolicy {
  /** Attempts per call including the first; 1 means no retry. */
  readonly maxAttempts: number;
  readonly initialBackoffMs: number;
  readonly maxBackoffMs: number;
  readonly backoffMultiplier: number;
}

export interface RetryThrottleConfig {
  /** Bucket size, 1 to 1000 in gRPC. */
  readonly maxTokens: number;
  /** Tokens a successful call earns back. gRPC ignores decimals beyond 3. */
  readonly tokenRatio: number;
}

export class RetryThrottle {
  private readonly maxTokens: number;
  private readonly tokenRatio: number;
  private count: number;

  constructor({ maxTokens, tokenRatio }: RetryThrottleConfig) {
    this.maxTokens = maxTokens;
    this.tokenRatio = Math.floor(tokenRatio * 1000) / 1000;
    this.count = maxTokens;
  }

  get tokens(): number {
    return this.count;
  }

  /** Records a successful call. */
  recordSuccess(): void {
    this.count = Math.min(this.maxTokens, this.count + this.tokenRatio);
  }

  /** Records a failed attempt and returns whether a retry is still allowed. */
  recordFailure(): boolean {
    this.count = Math.max(0, this.count - 1);
    return this.count > this.maxTokens / 2;
  }
}

/** Full-jitter delay before retry number `retry` (1 for the first retry). */
export function backoffDelayMs(
  retry: number,
  policy: RetryPolicy,
  random: () => number = Math.random,
): number {
  const cap = Math.min(
    policy.initialBackoffMs * policy.backoffMultiplier ** (retry - 1),
    policy.maxBackoffMs,
  );
  return random() * cap;
}

/**
 * Call after an attempt failed with a retryable error. Returns the delay before the next
 * attempt, or null when the call should fail now (attempts used up or the budget is spent).
 * Like grpc-go, the failure takes a token even when it was the last attempt.
 */
export function nextRetryDelayMs(
  attemptsMade: number,
  policy: RetryPolicy,
  throttle?: RetryThrottle,
  random: () => number = Math.random,
): number | null {
  const budgetAllows = throttle ? throttle.recordFailure() : true;
  if (!budgetAllows || attemptsMade >= policy.maxAttempts) return null;
  return backoffDelayMs(attemptsMade, policy, random);
}

export interface RetryOptions {
  readonly policy: RetryPolicy;
  readonly throttle?: RetryThrottle;
  /** Only errors that mean the request was not processed, e.g. UNAVAILABLE or 503. */
  readonly isRetryable: (error: unknown) => boolean;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `call`, retrying retryable failures within the policy and the budget. */
export async function callWithRetry<T>(call: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { policy, throttle, isRetryable, sleep = wait, random = Math.random } = options;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const result = await call();
      throttle?.recordSuccess();
      return result;
    } catch (error) {
      if (!isRetryable(error)) throw error;
      const delay = nextRetryDelayMs(attempt, policy, throttle, random);
      if (delay === null) throw error;
      await sleep(delay);
    }
  }
}
