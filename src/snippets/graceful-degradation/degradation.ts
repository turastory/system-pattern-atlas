/**
 * Graceful degradation for a page built from several dependencies
 * (sources in research/claims/graceful-degradation.tsv).
 *
 * Every part of the page is essential or optional:
 * - An essential part has no fallback. If it fails or runs past its timeout, the page fails.
 * - An optional part that fails or runs past its (short) timeout is replaced, in this order, by
 *   the last good copy from the cache when `useStale` is on (nginx proxy_cache_use_stale), by a
 *   static default when one is given (nginx error_page to a fixed body), or by nothing: the page
 *   leaves the part out (Hystrix calls this "fail silent").
 * - A kill switch turns an optional part off: no call is made and the fallback is used at once.
 *   A kill switch on an essential part fails the page, so keep essential parts off that list.
 *
 * `resolvePart` and `pageStatus` are pure, so the simulation runs the same rules; `composePage`
 * applies them to real async calls.
 */

export type Criticality = "essential" | "optional";

export interface PartConfig<T = unknown> {
  readonly name: string;
  readonly criticality: Criticality;
  /** Longest wait for this part, in ms (nginx proxy_read_timeout). */
  readonly timeoutMs: number;
  /** How long a good answer is served from the cache without a call, in ms (nginx proxy_cache_valid). 0: no cache. */
  readonly cacheValidMs: number;
  /** Serve the last good copy, however old, when the call fails (nginx proxy_cache_use_stale error timeout). */
  readonly useStale: boolean;
  /** A fixed answer used when there is no copy to serve (nginx error_page = @fallback). */
  readonly staticFallback?: T;
}

/** The nginx directive each value maps to, for labels. */
export const CONFIG_NAMES = {
  timeoutMs: "proxy_read_timeout",
  cacheValidMs: "proxy_cache_valid",
  useStale: "proxy_cache_use_stale",
  staticFallback: "error_page",
} as const satisfies Partial<Record<keyof PartConfig, string>>;

/** What happened to the call. "skipped": a kill switch is on, no call was made. */
export type CallOutcome<T> =
  | { readonly kind: "ok"; readonly value: T }
  | { readonly kind: "error" }
  | { readonly kind: "timeout" }
  | { readonly kind: "skipped" };

/** Where the part's content came from. */
export type PartSource = "fresh" | "cached" | "stale" | "static" | "omitted" | "failed";

export interface PartResult<T> {
  readonly source: PartSource;
  readonly value?: T;
}

export interface CacheEntry<T> {
  readonly value: T;
  readonly storedAt: number;
}

/** True while a cached copy may be served without calling the dependency. */
export function isFresh(config: PartConfig, entry: CacheEntry<unknown> | undefined, nowMs: number) {
  return entry !== undefined && nowMs - entry.storedAt < config.cacheValidMs;
}

/** Turns one call outcome into the part's content, following the fallback order above. */
export function resolvePart<T>(
  config: PartConfig<T>,
  outcome: CallOutcome<T>,
  cached: CacheEntry<T> | undefined,
): PartResult<T> {
  if (outcome.kind === "ok") return { source: "fresh", value: outcome.value };
  if (config.criticality === "essential") return { source: "failed" };
  if (config.useStale && cached) return { source: "stale", value: cached.value };
  if (config.staticFallback !== undefined)
    return { source: "static", value: config.staticFallback };
  return { source: "omitted" };
}

export type PageStatus = "full" | "degraded" | "failed";

/** A page fails when any part failed, and is degraded when any part fell back. */
export function pageStatus(sources: readonly PartSource[]): PageStatus {
  if (sources.includes("failed")) return "failed";
  if (sources.some((s) => s === "stale" || s === "static" || s === "omitted")) return "degraded";
  return "full";
}

export class PageFailedError extends Error {
  constructor(readonly part: string) {
    super(`essential part '${part}' failed`);
    this.name = "PageFailedError";
  }
}

/** Last good answer per part. One instance per process, shared by all requests. */
export class PartCache {
  private readonly entries: Record<string, CacheEntry<unknown>> = {};

  get<T>(name: string): CacheEntry<T> | undefined {
    return this.entries[name] as CacheEntry<T> | undefined;
  }

  set<T>(name: string, value: T, nowMs: number): void {
    this.entries[name] = { value, storedAt: nowMs };
  }
}

export interface PagePart<T> {
  readonly config: PartConfig<T>;
  readonly fetch: (signal: AbortSignal) => Promise<T>;
}

export interface ComposeOptions {
  readonly cache: PartCache;
  /** Names of parts whose kill switch is on (from a feature flag or ops toggle). */
  readonly killSwitch: readonly string[];
  readonly now?: () => number;
}

export interface Page {
  readonly status: Exclude<PageStatus, "failed">;
  readonly parts: Record<string, PartResult<unknown>>;
}

/**
 * Calls every part at once and builds the page. Rejects with PageFailedError as soon as an
 * essential part fails, and aborts the calls still running.
 */
export async function composePage(
  parts: readonly PagePart<unknown>[],
  { cache, killSwitch, now = Date.now }: ComposeOptions,
): Promise<Page> {
  const page = new AbortController();
  const resolved = parts.map(async ({ config, fetch }) => {
    const cached = cache.get(config.name);
    if (isFresh(config, cached, now())) return { source: "cached", value: cached!.value } as const;
    const outcome = killSwitch.includes(config.name)
      ? ({ kind: "skipped" } as const)
      : await callWithTimeout(fetch, config.timeoutMs, page.signal);
    if (outcome.kind === "ok" && config.cacheValidMs > 0)
      cache.set(config.name, outcome.value, now());
    const result = resolvePart(config, outcome, cached);
    if (result.source === "failed") throw new PageFailedError(config.name);
    return result;
  });
  try {
    const results = await Promise.all(resolved);
    const status = pageStatus(results.map((r) => r.source)) as Page["status"];
    return { status, parts: Object.fromEntries(parts.map((p, i) => [p.config.name, results[i]!])) };
  } finally {
    page.abort();
  }
}

async function callWithTimeout<T>(
  fetch: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  pageSignal: AbortSignal,
): Promise<CallOutcome<T>> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([timeout, pageSignal]);
  let onAbort: () => void = () => {};
  const aborted = new Promise<CallOutcome<T>>((resolve) => {
    onAbort = () => resolve(timeout.aborted ? { kind: "timeout" } : { kind: "error" });
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([
      fetch(signal).then(
        (value): CallOutcome<T> => ({ kind: "ok", value }),
        (): CallOutcome<T> => (timeout.aborted ? { kind: "timeout" } : { kind: "error" }),
      ),
      aborted,
    ]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
