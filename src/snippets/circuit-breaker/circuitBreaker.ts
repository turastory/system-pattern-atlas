/**
 * A count-based circuit breaker with the same rules as Resilience4j's COUNT_BASED window
 * (slow-call tracking left out):
 * - CLOSED: record the last `slidingWindowSize` outcomes. Once at least
 *   min(minimumNumberOfCalls, slidingWindowSize) are recorded and the failure rate is
 *   equal to or above `failureRateThreshold`, open.
 * - OPEN: reject every call. The first call after `waitDurationInOpenStateMs` moves to HALF_OPEN.
 * - HALF_OPEN: let `permittedNumberOfCallsInHalfOpenState` trial calls through and reject the
 *   rest. Judge the trials the same way: at or above the threshold opens again, below closes.
 * Each state starts with an empty window.
 */
export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  /** Failure rate in percent at or above which the breaker opens. */
  readonly failureRateThreshold: number;
  /** How many recent calls the failure rate is computed over while CLOSED. */
  readonly slidingWindowSize: number;
  /** Calls to record before the failure rate counts. */
  readonly minimumNumberOfCalls: number;
  /** How long to reject calls before letting trial calls through. */
  readonly waitDurationInOpenStateMs: number;
  /** Trial calls allowed while HALF_OPEN. */
  readonly permittedNumberOfCallsInHalfOpenState: number;
}

export class CallNotPermittedError extends Error {
  constructor(state: CircuitState) {
    super(`circuit breaker is ${state}`);
    this.name = "CallNotPermittedError";
  }
}

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  /** Recent outcomes in the current state, oldest first. `true` is a failure. */
  private outcomes: boolean[] = [];
  private openedAt = 0;
  private trialsLeft = 0;

  constructor(
    private readonly config: CircuitBreakerConfig,
    private readonly now: () => number = Date.now,
  ) {}

  getState(): CircuitState {
    return this.state;
  }

  /** Outcomes in the current state's window, oldest first (`true` = failure). */
  getOutcomes(): readonly boolean[] {
    return this.outcomes;
  }

  /** Failure rate of the current window in percent, or -1 before enough calls. */
  getFailureRate(): number {
    const windowSize = this.windowSize();
    const needed = Math.min(this.config.minimumNumberOfCalls, windowSize);
    if (this.outcomes.length === 0 || this.outcomes.length < needed) return -1;
    const failures = this.outcomes.filter(Boolean).length;
    return (failures / this.outcomes.length) * 100;
  }

  /** Asks to make a call. When it returns true, report the result with onSuccess or onError. */
  tryAcquirePermission(): boolean {
    if (this.state === "OPEN") {
      if (this.now() - this.openedAt < this.config.waitDurationInOpenStateMs) return false;
      this.transitionTo("HALF_OPEN");
    }
    if (this.state === "HALF_OPEN") {
      if (this.trialsLeft === 0) return false;
      this.trialsLeft -= 1;
    }
    return true;
  }

  onSuccess(): void {
    this.record(false);
  }

  onError(): void {
    this.record(true);
  }

  /** Runs `call` through the breaker, or throws CallNotPermittedError without calling it. */
  async run<T>(call: () => Promise<T>): Promise<T> {
    if (!this.tryAcquirePermission()) throw new CallNotPermittedError(this.state);
    try {
      const result = await call();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onError();
      throw error;
    }
  }

  private windowSize(): number {
    return this.state === "HALF_OPEN"
      ? this.config.permittedNumberOfCallsInHalfOpenState
      : this.config.slidingWindowSize;
  }

  private record(failed: boolean): void {
    if (this.state === "OPEN") return;
    this.outcomes.push(failed);
    if (this.outcomes.length > this.windowSize()) this.outcomes.shift();
    const rate = this.getFailureRate();
    if (rate === -1) return;
    if (rate >= this.config.failureRateThreshold) this.transitionTo("OPEN");
    else if (this.state === "HALF_OPEN") this.transitionTo("CLOSED");
  }

  private transitionTo(state: CircuitState): void {
    this.state = state;
    this.outcomes = [];
    if (state === "OPEN") this.openedAt = this.now();
    if (state === "HALF_OPEN") this.trialsLeft = this.config.permittedNumberOfCallsInHalfOpenState;
  }
}
