/**
 * Deciding whether a failed attempt is retried. Sources in research/claims/retry.tsv.
 * - `maxAttempts` counts every attempt, the first one included (Resilience4j and gRPC meaning;
 *   Envoy's `num_retries` counts retries only).
 * - A failure is retried only when sending the same request again is safe:
 *   - "connect-failure": the request never reached the server, so any request may be resent.
 *   - "unavailable" (503) and "timeout": the server may have applied the request, so only an
 *     idempotent request (GET, PUT, DELETE, or one carrying an idempotency key) is resent.
 *     RFC 9110 says a client SHOULD NOT automatically retry a non-idempotent request otherwise.
 *   - "client-error" (4xx): the same request gets the same answer, so it is never retried.
 *   - "breaker-open": a circuit breaker rejected the call without sending it. Retrying would only
 *     wait out the attempts, so it is not retried (Resilience4j CallNotPermittedException).
 * - `timeoutMs` is the budget for the whole call, every attempt and wait included. A retry that
 *   could only start at or after that deadline is not started.
 * - The wait before a retry is fixed here (`waitDurationMs`). Growing it per attempt is
 *   exponential backoff, a separate entry.
 */
export interface RetryConfig {
  /** Resilience4j `maxAttempts`: attempts including the first. 1 disables retries. */
  readonly maxAttempts: number;
  /** Resilience4j `waitDuration`: the fixed wait before each retry. */
  readonly waitDurationMs: number;
  /** Budget for the whole call including retries, e.g. a deadline. 0 means none. */
  readonly timeoutMs: number;
}

/** The config field each value maps to, for labels. */
export const CONFIG_NAMES = {
  maxAttempts: "maxAttempts",
  waitDurationMs: "waitDuration",
  timeoutMs: "timeout",
} as const satisfies Record<keyof RetryConfig, string>;

export type FailureKind =
  "connect-failure" | "unavailable" | "timeout" | "client-error" | "breaker-open";

export type StopReason =
  "not-retryable" | "not-idempotent" | "breaker-open" | "attempts-exhausted" | "budget-exhausted";

export type RetryDecision =
  | { readonly retry: true; readonly delayMs: number }
  | { readonly retry: false; readonly reason: StopReason };

export interface FailedAttempt {
  readonly failure: FailureKind;
  /** Attempts made so far, this one included. */
  readonly attempts: number;
  /** Time since the call started, when this attempt failed. */
  readonly elapsedMs: number;
  /** Resending has the same effect as sending once (method or idempotency key). */
  readonly idempotent: boolean;
}

/** Whether the request may have reached the server and been applied. */
export function mayHaveBeenApplied(failure: FailureKind): boolean {
  return failure === "unavailable" || failure === "timeout";
}

/** Decides what to do after a failed attempt. */
export function decideRetry(attempt: FailedAttempt, config: RetryConfig): RetryDecision {
  const { failure, attempts, elapsedMs, idempotent } = attempt;
  if (failure === "client-error") return { retry: false, reason: "not-retryable" };
  if (failure === "breaker-open") return { retry: false, reason: "breaker-open" };
  if (mayHaveBeenApplied(failure) && !idempotent) {
    return { retry: false, reason: "not-idempotent" };
  }
  if (attempts >= config.maxAttempts) return { retry: false, reason: "attempts-exhausted" };
  if (config.timeoutMs > 0 && elapsedMs + config.waitDurationMs >= config.timeoutMs) {
    return { retry: false, reason: "budget-exhausted" };
  }
  return { retry: true, delayMs: config.waitDurationMs };
}

/** An error that says which kind of failure an attempt ended with. */
export class AttemptError extends Error {
  constructor(
    readonly failure: FailureKind,
    message: string = failure,
  ) {
    super(message);
    this.name = "AttemptError";
  }
}

export class RetriesExhaustedError extends Error {
  constructor(
    readonly reason: StopReason,
    readonly attempts: number,
    override readonly cause: unknown,
  ) {
    super(`gave up after ${attempts} attempt(s): ${reason}`);
    this.name = "RetriesExhaustedError";
  }
}

export interface RetryOptions {
  readonly config: RetryConfig;
  readonly idempotent: boolean;
  /** Maps an error thrown by `send` to a failure kind. Unknown errors are not retried. */
  readonly classify?: (error: unknown) => FailureKind;
  readonly sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  readonly now?: () => number;
}

const defaultClassify = (error: unknown): FailureKind =>
  error instanceof AttemptError ? error.failure : "client-error";

/**
 * Runs `send` and retries it by `decideRetry`. `send` gets a signal that aborts when the whole
 * call's budget runs out; give each attempt its own timeout inside `send` (e.g. fetch with
 * AbortSignal.any([signal, AbortSignal.timeout(perTryMs)])).
 */
export async function callWithRetry<T>(
  send: (signal: AbortSignal, attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const { config, idempotent, classify = defaultClassify, sleep = wait, now = Date.now } = options;
  const startedAt = now();
  const budget =
    config.timeoutMs > 0 ? AbortSignal.timeout(config.timeoutMs) : new AbortController().signal;
  for (let attempts = 1; ; attempts += 1) {
    try {
      return await send(budget, attempts);
    } catch (error) {
      if (budget.aborted) throw new RetriesExhaustedError("budget-exhausted", attempts, error);
      const decision = decideRetry(
        { failure: classify(error), attempts, elapsedMs: now() - startedAt, idempotent },
        config,
      );
      if (!decision.retry) throw new RetriesExhaustedError(decision.reason, attempts, error);
      try {
        await sleep(decision.delayMs, budget);
      } catch {
        throw new RetriesExhaustedError("budget-exhausted", attempts, error);
      }
    }
  }
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
