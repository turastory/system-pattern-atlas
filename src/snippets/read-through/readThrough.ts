/**
 * A read-through cache in process, used as is by the recorded runs on this page. The application
 * only calls `get(key)`; the cache owns the loader and calls it on a miss, the way Caffeine's
 * LoadingCache or Coherence's CacheStore do:
 * - Miss: call the loader, store the value, return it. While one load of a key is in flight,
 *   other `get`s of that key wait for it (`coalesce`, Caffeine's behaviour) instead of loading
 *   again. A failed load stores nothing and every waiter gets the error.
 * - expireAfterWriteMs: an entry older than this is a miss again, and the read waits for the load.
 * - refreshAfterWriteMs: a read of an entry older than this, but not yet expired, returns the
 *   current value and reloads it in the background (refresh-ahead). If the reload fails, the old
 *   value stays.
 */

export type Loader<V> = (key: string) => Promise<V>;

export interface LoadingCacheOptions {
  readonly expireAfterWriteMs: number;
  /** Omit for no refresh-ahead. Must be less than expireAfterWriteMs. */
  readonly refreshAfterWriteMs?: number;
  /** Share one in-flight load per key between concurrent misses (default true). */
  readonly coalesce?: boolean;
  /** Clock in ms; tests move it by hand. */
  readonly now?: () => number;
}

export type Outcome = "hit" | "miss" | "joined" | "refresh";

interface Entry<V> {
  readonly value: V;
  readonly writtenAt: number;
}

export class LoadingCache<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly inFlight = new Map<string, Promise<V>>();
  private readonly refreshing = new Set<string>();
  private readonly loader: Loader<V>;
  private readonly options: LoadingCacheOptions;
  private readonly now: () => number;
  /** Loader calls so far, refreshes included. */
  loads = 0;

  constructor(loader: Loader<V>, options: LoadingCacheOptions) {
    this.loader = loader;
    this.options = options;
    this.now = options.now ?? (() => performance.now());
  }

  async get(key: string): Promise<V> {
    return (await this.getWithOutcome(key)).value;
  }

  /** `get`, also saying whether the value came from the cache, a load or another caller's load. */
  async getWithOutcome(key: string): Promise<{ value: V; outcome: Outcome }> {
    const entry = this.entries.get(key);
    const age = entry ? this.now() - entry.writtenAt : Infinity;
    if (entry && age < this.options.expireAfterWriteMs) {
      const refreshAfter = this.options.refreshAfterWriteMs;
      if (refreshAfter !== undefined && age >= refreshAfter && !this.refreshing.has(key)) {
        this.refresh(key);
        return { value: entry.value, outcome: "refresh" };
      }
      return { value: entry.value, outcome: "hit" };
    }
    const pending = this.options.coalesce === false ? undefined : this.inFlight.get(key);
    if (pending) return { value: await pending, outcome: "joined" };
    return { value: await this.load(key), outcome: "miss" };
  }

  private load(key: string): Promise<V> {
    this.loads += 1;
    const pending = this.loader(key).then((value) => {
      this.entries.set(key, { value, writtenAt: this.now() });
      return value;
    });
    if (this.options.coalesce !== false) {
      this.inFlight.set(key, pending);
      const clear = () => {
        if (this.inFlight.get(key) === pending) this.inFlight.delete(key);
      };
      pending.then(clear, clear);
    }
    return pending;
  }

  private refresh(key: string): void {
    this.refreshing.add(key);
    this.loads += 1;
    this.loader(key)
      .then(
        (value) => this.entries.set(key, { value, writtenAt: this.now() }),
        () => undefined,
      )
      .finally(() => this.refreshing.delete(key));
  }
}
