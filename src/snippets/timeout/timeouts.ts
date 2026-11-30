/**
 * Envoy's timeout rules for one request, as a state machine driven by a clock you control
 * (Envoy v1.36 router; sources in research/claims/timeout.tsv):
 * - The route `timeout` starts once Envoy has received the whole downstream request (at once for
 *   a request without a body) and covers every attempt and every backoff.
 *   When it fires, Envoy answers 504 and does not retry. 0 disables it.
 * - Each attempt first gets a connection. If connecting takes longer than the cluster
 *   `connect_timeout`, the attempt ends as a connect failure.
 * - `per_try_timeout` starts once the attempt has a connection and limits the wait for the
 *   response. Envoy ignores it when it is not shorter than a non-zero route `timeout`.
 * - A connect failure or per-try timeout is retried while `num_retries` allows (retry_on must
 *   include connect-failure and reset, or 5xx). Before each retry Envoy waits a fully jittered
 *   backoff: random in [0, interval), where interval starts at `base_interval` and doubles up
 *   to `max_interval`.
 * - With no retry left, a connect failure ends with 503 and a per-try timeout with 504.
 * A timer and an event due at the same moment resolve in favour of the timer.
 */
export interface TimeoutConfig {
  /** Cluster `connect_timeout`. Envoy's default is 5 s. */
  readonly connectTimeoutMs: number;
  /** Route `timeout`, the whole request including retries. Default 15 s; 0 disables it. */
  readonly timeoutMs: number;
  /** Route `retry_policy.per_try_timeout`. 0 means unset. */
  readonly perTryTimeoutMs: number;
  /** `retry_policy.num_retries`. Envoy's default is 1. */
  readonly numRetries: number;
  /**
   * `retry_policy.retry_back_off.base_interval`. Required inside `retry_back_off`; without
   * `retry_back_off` Envoy uses 25 ms.
   */
  readonly baseIntervalMs: number;
  /** `retry_policy.retry_back_off.max_interval`. Default 10 x base_interval; must be >= it. */
  readonly maxIntervalMs: number;
}

/** The Envoy field each config value maps to, for labels. */
export const CONFIG_NAMES = {
  connectTimeoutMs: "connect_timeout",
  timeoutMs: "timeout",
  perTryTimeoutMs: "per_try_timeout",
  numRetries: "num_retries",
  baseIntervalMs: "base_interval",
  maxIntervalMs: "max_interval",
} as const satisfies Record<keyof TimeoutConfig, string>;

/** The per-try timeout Envoy applies: unset when it is not below a non-zero route timeout. */
export function effectivePerTryTimeoutMs(config: TimeoutConfig): number {
  const { perTryTimeoutMs, timeoutMs } = config;
  return timeoutMs > 0 && perTryTimeoutMs >= timeoutMs ? 0 : perTryTimeoutMs;
}

/**
 * Envoy's JitteredExponentialBackOffStrategy: random in [0, interval), interval doubling to max.
 * With the 25 ms default the draws are 0-24, 0-49, 0-99 ms (v1.36.4 backoff_strategy.cc). The
 * router docs' examples (0-74 ms, 0-174 ms for the 2nd and 3rd retry) don't match this code.
 */
export class Backoff {
  private interval: number;

  constructor(
    private readonly config: Pick<TimeoutConfig, "baseIntervalMs" | "maxIntervalMs">,
    private readonly random: () => number = Math.random,
  ) {
    this.interval = config.baseIntervalMs;
  }

  nextDelayMs(): number {
    const delay = Math.floor(this.random() * this.interval);
    this.interval = Math.min(this.interval * 2, this.config.maxIntervalMs);
    return delay;
  }
}

export type Phase = "connecting" | "waiting" | "backoff" | "done";
export type AttemptEnd = "response" | "connect-timeout" | "per-try-timeout" | "timeout";
export type ResultKind = "success" | "connect-failure" | "per-try-timeout" | "timeout";

export interface Attempt {
  /** 1 for the first attempt. */
  readonly number: number;
  readonly startedAt: number;
  connectedAt: number | null;
  endedAt: number | null;
  end: AttemptEnd | null;
}

export interface Result {
  readonly kind: ResultKind;
  /** What the caller receives: 200, or Envoy's 503 / 504. */
  readonly status: 200 | 503 | 504;
  readonly at: number;
}

export class TimedRequest {
  readonly startedAt: number;
  /** Absolute time the route `timeout` fires, or Infinity when disabled. */
  readonly routeDeadline: number;
  readonly attempts: Attempt[] = [];
  phase: Phase = "connecting";
  result: Result | null = null;
  private readonly perTryTimeoutMs: number;
  private readonly backoff: Backoff;
  private backoffEndsAt = Infinity;

  constructor(
    private readonly config: TimeoutConfig,
    now: number,
    random: () => number = Math.random,
  ) {
    this.startedAt = now;
    this.routeDeadline = config.timeoutMs > 0 ? now + config.timeoutMs : Infinity;
    this.perTryTimeoutMs = effectivePerTryTimeoutMs(config);
    this.backoff = new Backoff(config, random);
    this.startAttempt(now);
  }

  get attempt(): Attempt {
    const current = this.attempts.at(-1);
    if (!current) throw new Error("no attempt");
    return current;
  }

  /** Retries left: num_retries minus the retries already started. */
  get retriesLeft(): number {
    return this.config.numRetries - (this.attempts.length - 1);
  }

  /** When the current phase's own timer fires (connect, per-try or backoff end). */
  get phaseDeadline(): number {
    switch (this.phase) {
      case "connecting":
        return this.attempt.startedAt + this.config.connectTimeoutMs;
      case "waiting":
        return this.perTryTimeoutMs > 0
          ? (this.attempt.connectedAt ?? 0) + this.perTryTimeoutMs
          : Infinity;
      case "backoff":
        return this.backoffEndsAt;
      case "done":
        return Infinity;
    }
  }

  /** The next time a timer fires, or Infinity. */
  get nextTimerAt(): number {
    return this.phase === "done" ? Infinity : Math.min(this.routeDeadline, this.phaseDeadline);
  }

  /** Fires every timer due at or before `now`, in time order. */
  fireTimers(now: number): void {
    while (this.nextTimerAt <= now) {
      const at = this.nextTimerAt;
      if (this.routeDeadline <= this.phaseDeadline) {
        this.endAttempt(at, "timeout");
        this.finish("timeout", 504, at);
      } else if (this.phase === "connecting") {
        this.endAttempt(at, "connect-timeout");
        this.retryOrFinish("connect-failure", 503, at);
      } else if (this.phase === "waiting") {
        this.endAttempt(at, "per-try-timeout");
        this.retryOrFinish("per-try-timeout", 504, at);
      } else {
        this.startAttempt(at);
      }
    }
  }

  /** The connection for attempt `attemptNumber` is ready. Stale attempts are ignored. */
  connected(attemptNumber: number, now: number): void {
    this.fireTimers(now);
    if (this.phase !== "connecting" || this.attempt.number !== attemptNumber) return;
    this.attempt.connectedAt = now;
    this.phase = "waiting";
  }

  /** The response for attempt `attemptNumber` arrived. Stale attempts are ignored. */
  responded(attemptNumber: number, now: number): void {
    this.fireTimers(now);
    if (this.phase !== "waiting" || this.attempt.number !== attemptNumber) return;
    this.endAttempt(now, "response");
    this.finish("success", 200, now);
  }

  private startAttempt(now: number): void {
    this.attempts.push({
      number: this.attempts.length + 1,
      startedAt: now,
      connectedAt: null,
      endedAt: null,
      end: null,
    });
    this.phase = "connecting";
  }

  private endAttempt(now: number, end: AttemptEnd): void {
    if (this.phase === "backoff") return;
    this.attempt.endedAt = now;
    this.attempt.end = end;
  }

  private retryOrFinish(kind: ResultKind, status: 503 | 504, now: number): void {
    if (this.retriesLeft <= 0) {
      this.finish(kind, status, now);
      return;
    }
    this.backoffEndsAt = now + this.backoff.nextDelayMs();
    this.phase = "backoff";
  }

  private finish(kind: ResultKind, status: Result["status"], now: number): void {
    this.result = { kind, status, at: now };
    this.phase = "done";
  }
}

/**
 * Nearest-rank percentile (p in 0..100) of observed latencies. Start a timeout from a high
 * percentile of the dependency's latency, e.g. p99.9 for about 0.1% false timeouts.
 */
export function percentile(latencies: readonly number[], p: number): number {
  if (latencies.length === 0) return Number.NaN;
  const sorted = [...latencies].sort((a, b) => a - b);
  // Round first so 99.9% of 1000 is rank 999, not 1000 from floating-point error.
  const rank = Math.max(1, Math.ceil(Number(((p / 100) * sorted.length).toFixed(6))));
  return sorted[rank - 1] ?? Number.NaN;
}

/**
 * The same budget in application code: an overall timeout for the call, a per-try timeout for
 * each attempt, and a retry only after a per-try timeout. `send` must stop when the signal aborts
 * (fetch does). The connect timeout belongs to the HTTP client's connection settings.
 */
export async function callWithTimeouts<T>(
  send: (signal: AbortSignal) => Promise<T>,
  config: Omit<TimeoutConfig, "connectTimeoutMs">,
  random: () => number = Math.random,
): Promise<T> {
  const overall =
    config.timeoutMs > 0 ? AbortSignal.timeout(config.timeoutMs) : new AbortController().signal;
  const perTryMs = effectivePerTryTimeoutMs({ ...config, connectTimeoutMs: 0 });
  const backoff = new Backoff(config, random);
  for (let retry = 0; ; retry += 1) {
    const perTry = perTryMs > 0 ? AbortSignal.timeout(perTryMs) : null;
    try {
      return await send(perTry ? AbortSignal.any([overall, perTry]) : overall);
    } catch (error) {
      if (overall.aborted) throw overall.reason;
      if (!perTry?.aborted || retry >= config.numRetries) throw error;
    }
    await sleep(backoff.nextDelayMs(), overall);
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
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
