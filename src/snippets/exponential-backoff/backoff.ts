/**
 * Capped exponential backoff with gRPC's retryPolicy rules (gRFC A6, grpc-go stream.go):
 * - The n-th retry (n = 1 for the first retry) waits
 *   min(initialBackoff * backoffMultiplier^(n-1), maxBackoff), the "cap" below.
 * - gRPC multiplies that cap by random(0.8, 1.2), so a wait can be slightly below
 *   initialBackoff or above maxBackoff. gRPC has no setting that turns this factor off.
 *   `jitter: "none"` exists only in this example and the simulation, to show the bare curve;
 *   a gRPC client always jitters. Other jitter shapes are the jitter entry's topic.
 * - maxAttempts counts the first attempt (gRPC treats values above 5 as 5 by default).
 * Without maxBackoff the waits grow without bound: 100 ms doubled 10 times is over 100 s.
 */
export interface BackoffPolicy {
  /** retryPolicy `maxAttempts`: attempts including the first. */
  readonly maxAttempts: number;
  /** retryPolicy `initialBackoff`: the cap of the first retry's wait. */
  readonly initialBackoffMs: number;
  /** retryPolicy `maxBackoff`: no cap grows beyond this. */
  readonly maxBackoffMs: number;
  /** retryPolicy `backoffMultiplier`: how much the cap grows per retry. 1 is a fixed wait. */
  readonly backoffMultiplier: number;
}

/** The gRPC service config field each value maps to, for labels. */
export const CONFIG_NAMES = {
  maxAttempts: "maxAttempts",
  initialBackoffMs: "initialBackoff",
  maxBackoffMs: "maxBackoff",
  backoffMultiplier: "backoffMultiplier",
} as const satisfies Record<keyof BackoffPolicy, string>;

/** "none" is a model-only view of the bare curve; real gRPC clients always use "grpc". */
export type Jitter = "grpc" | "none";

/** The wait before retry `retry` (1 = first retry) before jitter. */
export function backoffCapMs(retry: number, policy: BackoffPolicy): number {
  const grown = policy.initialBackoffMs * policy.backoffMultiplier ** (retry - 1);
  return Math.min(grown, policy.maxBackoffMs);
}

/** The wait before retry `retry`, with gRPC's random(0.8, 1.2) factor unless jitter is "none". */
export function backoffDelayMs(
  retry: number,
  policy: BackoffPolicy,
  jitter: Jitter = "grpc",
  random: () => number = Math.random,
): number {
  const cap = backoffCapMs(retry, policy);
  return jitter === "none" ? cap : cap * (0.8 + 0.4 * random());
}

/** The cap of every retry the policy allows: maxAttempts - 1 values. */
export function delayCurve(policy: BackoffPolicy): number[] {
  return Array.from({ length: Math.max(0, policy.maxAttempts - 1) }, (_, i) =>
    backoffCapMs(i + 1, policy),
  );
}

/** The first retry whose cap reaches maxBackoff, or null if the policy never gets there. */
export function retryReachingCap(policy: BackoffPolicy): number | null {
  const curve = delayCurve(policy);
  const index = curve.findIndex((cap) => cap >= policy.maxBackoffMs);
  return index === -1 ? null : index + 1;
}

export interface BackoffOptions {
  readonly policy: BackoffPolicy;
  /** Only failures where another try can succeed, e.g. gRPC UNAVAILABLE or HTTP 503. */
  readonly isRetryable: (error: unknown) => boolean;
  readonly jitter?: Jitter;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `call`, waiting the backoff before each retry of a retryable failure. */
export async function callWithBackoff<T>(
  call: (attempt: number) => Promise<T>,
  options: BackoffOptions,
): Promise<T> {
  const { policy, isRetryable, jitter = "grpc", sleep = wait, random = Math.random } = options;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await call(attempt);
    } catch (error) {
      if (!isRetryable(error) || attempt >= policy.maxAttempts) throw error;
      await sleep(backoffDelayMs(attempt, policy, jitter, random));
    }
  }
}
