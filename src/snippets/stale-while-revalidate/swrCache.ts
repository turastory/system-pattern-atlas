/**
 * An in-process cache with the three lifetimes of HTTP stale-while-revalidate (RFC 5861):
 * - fresh (age < maxAgeMs): return the cached value.
 * - stale within staleWhileRevalidateMs after that: return the cached value at once and start
 *   one background refresh; callers during that refresh share it instead of starting more.
 * - older, or nothing cached: wait for the loader. If the loader fails and the value is still
 *   within staleIfErrorMs after it went stale, return the stale value instead of the error.
 */

export interface SwrOptions {
  readonly maxAgeMs: number;
  readonly staleWhileRevalidateMs: number;
  readonly staleIfErrorMs?: number;
  /** The clock, injectable for tests. */
  readonly now?: () => number;
}

/** How a get was answered, like nginx's $upstream_cache_status. */
export type CacheStatus = "HIT" | "STALE" | "MISS" | "EXPIRED" | "STALE_ON_ERROR";

interface Entry<T> {
  value: T;
  storedAt: number;
  refreshing?: Promise<T>;
}

export class SwrCache<T> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly now: () => number;

  constructor(
    private readonly load: (key: string) => Promise<T>,
    private readonly options: SwrOptions,
  ) {
    this.now = options.now ?? Date.now;
  }

  async get(key: string): Promise<{ readonly value: T; readonly status: CacheStatus }> {
    const entry = this.entries.get(key);
    if (!entry) return { value: await this.fill(key), status: "MISS" };
    const age = this.now() - entry.storedAt;
    if (age < this.options.maxAgeMs) return { value: entry.value, status: "HIT" };
    const staleFor = age - this.options.maxAgeMs;
    if (staleFor < this.options.staleWhileRevalidateMs) {
      this.refresh(key, entry).catch(() => {
        // A failed background refresh keeps the stale entry; the next get past the window
        // tries the loader again.
      });
      return { value: entry.value, status: "STALE" };
    }
    try {
      return { value: await this.refresh(key, entry), status: "EXPIRED" };
    } catch (error) {
      if (staleFor < (this.options.staleIfErrorMs ?? 0))
        return { value: entry.value, status: "STALE_ON_ERROR" };
      throw error;
    }
  }

  private async fill(key: string): Promise<T> {
    const value = await this.load(key);
    this.entries.set(key, { value, storedAt: this.now() });
    return value;
  }

  /** One refresh per entry at a time; concurrent callers share the same promise. */
  private refresh(key: string, entry: Entry<T>): Promise<T> {
    entry.refreshing ??= this.fill(key).finally(() => {
      entry.refreshing = undefined;
    });
    return entry.refreshing;
  }
}
