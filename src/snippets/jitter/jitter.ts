/**
 * Jittered exponential backoff: four ways to pick the wait before a retry.
 * The cap of retry n (n = 1 for the first retry) is
 *   min(exponentialMaxWaitDuration, waitDuration * exponentialBackoffMultiplier^(n-1)).
 * - "none": wait exactly the cap. Clients that failed together retry together.
 * - "full": random(0, cap). "Full Jitter" in the AWS Architecture Blog; the AWS SDKs' standard
 *   retry mode and Envoy's retry_back_off work this way.
 * - "equal": cap/2 + random(0, cap/2). "Equal Jitter": always keeps half of the backoff.
 * - "decorrelated": min(maxWait, random(waitDuration, previous * 3)), starting from
 *   previous = waitDuration. "Decorrelated Jitter": grows from the last random wait, not from n.
 * - "randomized": Resilience4j's enableRandomizedWait with enableExponentialBackoff. It spreads
 *   the uncapped wait by +-randomizedWaitFactor and only then applies exponentialMaxWaitDuration,
 *   so once the uncapped wait times (1 - randomizedWaitFactor) passes the cap, every client waits
 *   exactly the cap again. (gRPC caps first and then multiplies by random(0.8, 1.2).)
 * Resilience4j draws from [low, high + 1) ms and truncates; this example draws from [low, high).
 */
export interface JitterPolicy {
  /** Resilience4j `waitDuration`: the first retry's wait before jitter. */
  readonly waitDurationMs: number;
  /** Resilience4j `exponentialBackoffMultiplier`. "decorrelated" ignores it and uses 3. */
  readonly exponentialBackoffMultiplier: number;
  /** Resilience4j `exponentialMaxWaitDuration`: the cap. */
  readonly exponentialMaxWaitDurationMs: number;
  /** Resilience4j `randomizedWaitFactor`, 0 to 1. Only "randomized" uses it. */
  readonly randomizedWaitFactor: number;
}

/** The Resilience4j retry property each value maps to, for labels. */
export const CONFIG_NAMES = {
  waitDurationMs: "waitDuration",
  exponentialBackoffMultiplier: "exponentialBackoffMultiplier",
  exponentialMaxWaitDurationMs: "exponentialMaxWaitDuration",
  randomizedWaitFactor: "randomizedWaitFactor",
} as const satisfies Record<keyof JitterPolicy, string>;

export const JITTER_KINDS = ["none", "full", "equal", "decorrelated", "randomized"] as const;
export type JitterKind = (typeof JITTER_KINDS)[number];

/** The wait before retry `retry` (1 = first) before the cap. */
export function uncappedWaitMs(retry: number, policy: JitterPolicy): number {
  return policy.waitDurationMs * policy.exponentialBackoffMultiplier ** (retry - 1);
}

/** The wait before retry `retry` (1 = first) without jitter. */
export function backoffCapMs(retry: number, policy: JitterPolicy): number {
  return Math.min(uncappedWaitMs(retry, policy), policy.exponentialMaxWaitDurationMs);
}

/** Lowest and highest wait each kind can pick for retry `retry`, for drawing the ranges. */
export function waitRangeMs(
  kind: Exclude<JitterKind, "decorrelated">,
  retry: number,
  policy: JitterPolicy,
): readonly [number, number] {
  const cap = backoffCapMs(retry, policy);
  switch (kind) {
    case "none":
      return [cap, cap];
    case "full":
      return [0, cap];
    case "equal":
      return [cap / 2, cap];
    case "randomized": {
      const grown = uncappedWaitMs(retry, policy);
      const delta = grown * policy.randomizedWaitFactor;
      const max = policy.exponentialMaxWaitDurationMs;
      return [Math.min(grown - delta, max), Math.min(grown + delta, max)];
    }
  }
}

/**
 * Picks waits for the retries of one call. "decorrelated" remembers the last wait, so make one
 * Backoff per call (or per client loop) and call `next()` before every retry.
 */
export class Backoff {
  private retries = 0;
  private previousMs: number;

  constructor(
    readonly kind: JitterKind,
    readonly policy: JitterPolicy,
    private readonly random: () => number = Math.random,
  ) {
    this.previousMs = policy.waitDurationMs;
  }

  /** The wait before the next retry. */
  next(): number {
    this.retries += 1;
    const { policy, random } = this;
    const cap = backoffCapMs(this.retries, policy);
    switch (this.kind) {
      case "none":
        return cap;
      case "full":
        return random() * cap;
      case "equal":
        return cap / 2 + random() * (cap / 2);
      case "decorrelated": {
        const low = policy.waitDurationMs;
        const high = this.previousMs * 3;
        this.previousMs = Math.min(
          policy.exponentialMaxWaitDurationMs,
          low + random() * (high - low),
        );
        return this.previousMs;
      }
      case "randomized": {
        const grown = uncappedWaitMs(this.retries, policy);
        const delta = grown * policy.randomizedWaitFactor;
        const spread = grown - delta + random() * 2 * delta;
        return Math.min(Math.max(1, spread), policy.exponentialMaxWaitDurationMs);
      }
    }
  }
}

export interface RetryOptions {
  readonly kind: JitterKind;
  readonly policy: JitterPolicy;
  /** Attempts including the first (Resilience4j maxAttempts). */
  readonly maxAttempts: number;
  /** Only failures where another try can succeed, e.g. HTTP 503 or a connection reset. */
  readonly isRetryable: (error: unknown) => boolean;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `call`, waiting a jittered backoff before each retry of a retryable failure. */
export async function callWithJitter<T>(
  call: (attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const { kind, policy, maxAttempts, isRetryable, sleep = wait, random = Math.random } = options;
  const backoff = new Backoff(kind, policy, random);
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await call(attempt);
    } catch (error) {
      if (!isRetryable(error) || attempt >= maxAttempts) throw error;
      await sleep(backoff.next());
    }
  }
}
