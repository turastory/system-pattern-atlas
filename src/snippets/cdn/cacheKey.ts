/**
 * Two decisions an edge cache makes for every response, as small functions:
 * - edgeTtlSeconds: how long a shared cache may keep a response, read from Cache-Control the
 *   way nginx 1.30 reads it (ngx_http_upstream_process_cache_control): no-cache, no-store or
 *   private means "do not store", and s-maxage wins over max-age (RFC 9111 s.5.2.2.10).
 * - normalizedCacheKey: the key requests share, with only the query parameters the origin
 *   actually varies on, sorted, so tracking parameters and parameter order don't split copies.
 */

const DO_NOT_STORE = ["no-cache", "no-store", "private"];

/** Seconds a shared cache may keep a response with this Cache-Control; 0 means don't store. */
export function edgeTtlSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 0;
  const value = cacheControl.toLowerCase();
  if (DO_NOT_STORE.some((directive) => value.includes(directive))) return 0;
  const seconds = (name: string) => {
    const match = new RegExp(`(?:^|[\\s,])${name}=(\\d+)`).exec(value);
    return match ? Number(match[1]) : undefined;
  };
  return seconds("s-maxage") ?? seconds("max-age") ?? 0;
}

/**
 * Path plus the kept query parameters in name order, e.g.
 * "/item/p1?utm_source=a&size=2" with keep ["size"] becomes "/item/p1?size=2".
 */
export function normalizedCacheKey(url: string, keep: readonly string[]): string {
  const parsed = new URL(url, "http://edge.invalid");
  const kept = [...parsed.searchParams.entries()]
    .filter(([name]) => keep.includes(name))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  const query = new URLSearchParams(kept).toString();
  return query ? `${parsed.pathname}?${query}` : parsed.pathname;
}
