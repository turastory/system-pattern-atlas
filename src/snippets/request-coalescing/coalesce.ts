/**
 * Request coalescing for a Node.js service: concurrent calls for the same key share one call to
 * the source, the way Go's singleflight and this page's group.go do. Callers that arrive while a
 * call is in flight get the same value or the same error. Nothing is cached; once the call
 * settles, the next caller starts a new one.
 *
 * - maxAgeMs: a call older than this takes no new callers (nginx's proxy_cache_lock_age plays the
 *   same part), so one slow call cannot hold every later request.
 * - signal: a caller can stop waiting; the shared call goes on for the others.
 */
export interface CoalescerOptions {
  /** Stop adding callers to a call this old, in ms. Default: no limit. */
  readonly maxAgeMs?: number;
  readonly now?: () => number;
}

interface Flight<V> {
  readonly promise: Promise<V>;
  readonly startedAt: number;
}

export interface Answer<V> {
  readonly value: V;
  /** True when this caller waited on a call another caller started. */
  readonly joined: boolean;
}

export class Coalescer<V> {
  private readonly flights = new Map<string, Flight<V>>();
  private readonly maxAgeMs: number;
  private readonly now: () => number;

  constructor(options: CoalescerOptions = {}) {
    this.maxAgeMs = options.maxAgeMs ?? Infinity;
    this.now = options.now ?? Date.now;
  }

  async do(key: string, load: () => Promise<V>, signal?: AbortSignal): Promise<Answer<V>> {
    let flight = this.flights.get(key);
    const joined = flight !== undefined && this.now() - flight.startedAt < this.maxAgeMs;
    if (!joined) {
      const promise = load();
      const started: Flight<V> = { promise, startedAt: this.now() };
      flight = started;
      this.flights.set(key, started);
      // Only remove our own entry: a call past maxAgeMs may already have been replaced.
      const forget = () => {
        if (this.flights.get(key) === started) this.flights.delete(key);
      };
      promise.then(forget, forget);
    }
    const value = await (signal ? untilAborted(flight!.promise, signal) : flight!.promise);
    return { value, joined };
  }

  /** Calls in flight now. */
  get size(): number {
    return this.flights.size;
  }
}

function untilAborted<V>(promise: Promise<V>, signal: AbortSignal): Promise<V> {
  signal.throwIfAborted();
  return new Promise<V>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}
