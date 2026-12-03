/**
 * Retry-After on both sides of a 429 or 503 (sources in research/claims/retry-after.tsv).
 *
 * Server:
 * - `retryAfterHeader` writes delay-seconds, the whole seconds to wait after the response
 *   (RFC 9110 section 10.2.3). It rounds up, so a client never comes back early.
 * - `SlotPlanner` hands out different values to clients rejected together: each gets the
 *   earliest second that still has room, so the comeback matches what the server can take.
 *
 * Client:
 * - `parseRetryAfter` reads delay-seconds or an HTTP-date (compared with the client's clock).
 * - `retryDelay` waits what the header says when it parses and is no longer than
 *   `maxRetryAfterMs`, like Envoy's rate_limited_retry_back_off (a longer value is discarded).
 *   Otherwise it falls back to exponential back-off from `baseMs`. With `retryAfterJitter` 0.5 it
 *   waits a random time in [value, 1.5 x value), as Envoy v1.36.4 does (its docs and source).
 */

/** ms to wait from a Retry-After value received at `nowMs`, or undefined when it doesn't parse. */
export function parseRetryAfter(
  value: string | null | undefined,
  nowMs: number,
): number | undefined {
  if (value === null || value === undefined) return undefined;
  const text = value.trim();
  // delay-seconds = 1*DIGIT
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  // HTTP-date. Senders must use IMF-fixdate ("Fri, 31 Dec 1999 23:59:59 GMT"), which Date.parse
  // reads. RFC 9110 also asks recipients to accept two obsolete formats; this sketch doesn't
  // (Go's http.ParseTime does, see retryafter.go).
  const at = Date.parse(text);
  if (Number.isNaN(at) || !/GMT$/.test(text)) return undefined;
  return Math.max(0, at - nowMs);
}

/** delay-seconds for a wait of `ms`: whole seconds, rounded up. */
export function retryAfterHeader(ms: number): string {
  return String(Math.max(0, Math.ceil(ms / 1000)));
}

export interface ClientPolicy {
  /** Envoy retry_back_off.base_interval: the first exponential wait. */
  readonly baseMs: number;
  /** Envoy retry_back_off.max_interval: the longest exponential wait. */
  readonly maxMs: number;
  /** Envoy rate_limited_retry_back_off.max_interval: a longer Retry-After is ignored. */
  readonly maxRetryAfterMs: number;
  /** 0: wait exactly the value; 0.5: a random wait in [value, 1.5 x value) like Envoy. */
  readonly retryAfterJitter: number;
}

/** The config field each value maps to, for labels. */
export const CONFIG_NAMES = {
  baseMs: "base_interval",
  maxMs: "max_interval",
  maxRetryAfterMs: "rate_limited_retry_back_off.max_interval",
  retryAfterJitter: "",
} as const satisfies Record<keyof ClientPolicy, string>;

/**
 * Wait before retry number `retry` (0 for the first retry). `retryAfterMs` is the parsed header,
 * if any. `random` returns [0, 1). The exponential wait has no jitter here so a run is easy to
 * follow; add it in real code (see the jitter entry).
 */
export function retryDelay(
  policy: ClientPolicy,
  retry: number,
  retryAfterMs: number | undefined,
  random: () => number = Math.random,
): { ms: number; from: "retry-after" | "backoff" } {
  if (retryAfterMs !== undefined && retryAfterMs <= policy.maxRetryAfterMs) {
    return { ms: retryAfterMs * (1 + policy.retryAfterJitter * random()), from: "retry-after" };
  }
  return { ms: Math.min(policy.maxMs, policy.baseMs * 2 ** retry), from: "backoff" };
}

/**
 * Server side: hands each rejected request the earliest whole second, from `openAtMs` on, that
 * still has fewer than `perSecond` comebacks booked, and answers with the delay-seconds to it.
 */
export class SlotPlanner {
  private readonly booked = new Map<number, number>();

  constructor(
    readonly openAtMs: number,
    readonly perSecond: number,
  ) {}

  /** delay-seconds for a request rejected at `nowMs`. */
  assign(nowMs: number): number {
    // The arrival lands at nowMs + seconds x 1000, so pick seconds whose landing slot has room.
    let seconds = Math.max(1, Math.ceil((this.openAtMs - nowMs) / 1000));
    for (;;) {
      const slot = Math.floor((nowMs + seconds * 1000) / 1000);
      const count = this.booked.get(slot) ?? 0;
      if (count < this.perSecond) {
        this.booked.set(slot, count + 1);
        return seconds;
      }
      seconds += 1;
    }
  }
}
