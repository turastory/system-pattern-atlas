/**
 * Bulkheads in the shape of Resilience4j's two kinds (sources in research/claims/bulkhead.tsv):
 * - SemaphoreBulkhead: at most `maxConcurrentCalls` calls run at once, on the caller's own
 *   thread. A call that finds it full waits up to `maxWaitDuration` for a permit (in arrival
 *   order), then fails with BulkheadFullError. With the default 0 it fails at once.
 * - ThreadPoolBulkhead: calls run on the bulkhead's own pool, as java.util.concurrent's
 *   ThreadPoolExecutor does it: a new thread while fewer than `coreThreadPoolSize` run, then the
 *   queue up to `queueCapacity`, then more threads up to `maxThreadPoolSize`, then rejection.
 * Both cores are driven by a clock you pass in, so a simulation and a test can step them.
 * `Bulkhead.execute` wraps the semaphore core for real async code.
 */

export interface BulkheadConfig {
  /** Resilience4j default 25. */
  readonly maxConcurrentCalls: number;
  /** How long a call may wait for a permit, in ms. Resilience4j default 0. */
  readonly maxWaitDurationMs: number;
}

/** The Resilience4j property each value maps to, for labels. */
export const CONFIG_NAMES = {
  maxConcurrentCalls: "maxConcurrentCalls",
  maxWaitDurationMs: "maxWaitDuration",
} as const satisfies Record<keyof BulkheadConfig, string>;

export type Admission = "permitted" | "waiting" | "rejected";

interface Waiter<K> {
  readonly key: K;
  readonly expiresAt: number;
}

/** Semaphore bulkhead state. `K` identifies a call (an id, a resolver). */
export class SemaphoreCore<K> {
  private active = 0;
  private readonly waiters: Waiter<K>[] = [];

  constructor(readonly config: BulkheadConfig) {}

  get activeCalls(): number {
    return this.active;
  }

  get waitingCalls(): readonly K[] {
    return this.waiters.map((w) => w.key);
  }

  /** Free permits, as Resilience4j's availableConcurrentCalls metric. */
  get availableConcurrentCalls(): number {
    return this.config.maxConcurrentCalls - this.active;
  }

  /** A call asks for a permit. Waiters go first, so a newcomer never overtakes them. */
  tryEnter(key: K, nowMs: number): Admission {
    if (this.waiters.length === 0 && this.active < this.config.maxConcurrentCalls) {
      this.active += 1;
      return "permitted";
    }
    if (this.config.maxWaitDurationMs > 0) {
      this.waiters.push({ key, expiresAt: nowMs + this.config.maxWaitDurationMs });
      return "waiting";
    }
    return "rejected";
  }

  /**
   * A permitted call finished. Returns the waiter that now holds the permit, if any.
   * Call expire() first if waiters may have run out of time.
   */
  release(): K | null {
    this.active -= 1;
    const next = this.waiters.shift();
    if (!next) return null;
    this.active += 1;
    return next.key;
  }

  /** Removes one waiter whose wait ran out. False if it already holds a permit. */
  cancel(key: K): boolean {
    const index = this.waiters.findIndex((w) => w.key === key);
    if (index < 0) return false;
    this.waiters.splice(index, 1);
    return true;
  }

  /** Removes and returns the waiters whose maxWaitDuration has passed. */
  expire(nowMs: number): K[] {
    const expired: K[] = [];
    while (this.waiters.length > 0 && this.waiters[0]!.expiresAt <= nowMs) {
      expired.push(this.waiters.shift()!.key);
    }
    return expired;
  }
}

export interface ThreadPoolBulkheadConfig {
  /** Resilience4j default: available processors - 1 (at least 1). */
  readonly coreThreadPoolSize: number;
  /** Resilience4j default: available processors. */
  readonly maxThreadPoolSize: number;
  /** Resilience4j default 100. */
  readonly queueCapacity: number;
}

export type Submission = "running" | "queued" | "rejected";

/** Thread pool bulkhead state, following ThreadPoolExecutor's rules. */
export class ThreadPoolCore<K> {
  private threads = 0;
  private readonly queue: K[] = [];

  constructor(readonly config: ThreadPoolBulkheadConfig) {}

  get runningCalls(): number {
    return this.threads;
  }

  get queuedCalls(): readonly K[] {
    return this.queue;
  }

  submit(key: K): Submission {
    const { coreThreadPoolSize, maxThreadPoolSize, queueCapacity } = this.config;
    if (this.threads < coreThreadPoolSize) {
      this.threads += 1;
      return "running";
    }
    if (this.queue.length < queueCapacity) {
      this.queue.push(key);
      return "queued";
    }
    if (this.threads < maxThreadPoolSize) {
      this.threads += 1;
      return "running";
    }
    return "rejected";
  }

  /** A call finished. Returns the queued call its thread picks up next, if any. */
  complete(): K | null {
    const next = this.queue.shift();
    if (next !== undefined) return next;
    // Idle threads above the core size end after keepAliveDuration; this model ends them at once.
    this.threads -= 1;
    return null;
  }
}

export class BulkheadFullError extends Error {
  constructor(name: string) {
    super(`Bulkhead '${name}' is full and does not permit further calls`);
    this.name = "BulkheadFullError";
  }
}

/** A semaphore bulkhead for async calls. One instance per dependency. */
export class Bulkhead {
  private readonly core: SemaphoreCore<() => void>;
  private readonly timers = new Map<() => void, ReturnType<typeof setTimeout>>();

  constructor(
    readonly name: string,
    config: BulkheadConfig,
    private readonly now: () => number = Date.now,
  ) {
    this.core = new SemaphoreCore(config);
  }

  get availableConcurrentCalls(): number {
    return this.core.availableConcurrentCalls;
  }

  async execute<T>(call: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await call();
    } finally {
      const next = this.core.release();
      if (next) {
        clearTimeout(this.timers.get(next));
        this.timers.delete(next);
        next();
      }
    }
  }

  private acquire(): Promise<void> {
    return new Promise((resolve, reject) => {
      const admission = this.core.tryEnter(resolve, this.now());
      if (admission === "permitted") return resolve();
      if (admission === "rejected") return reject(new BulkheadFullError(this.name));
      const timer = setTimeout(() => {
        this.timers.delete(resolve);
        if (this.core.cancel(resolve)) reject(new BulkheadFullError(this.name));
      }, this.core.config.maxWaitDurationMs);
      this.timers.set(resolve, timer);
    });
  }
}
