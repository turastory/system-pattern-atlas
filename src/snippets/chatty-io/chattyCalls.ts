/**
 * Many small calls against one bigger call over a network where every call waits a fixed round
 * trip. The story scenes run `timeline`; `chunk` is the batching helper a client uses to keep
 * each request under the server's batch limit.
 */

/** Every call waits `rttMs` on the wire; the server spends `serverMsPerItem` on each item. */
export interface FixedLatencyNetwork {
  readonly rttMs: number;
  readonly serverMsPerItem: number;
}

export type Strategy =
  /** One request per item, each sent after the previous response arrives. */
  | { readonly kind: "one-by-one" }
  /** One request per item, at most `maxInFlight` waiting at once. */
  | { readonly kind: "concurrent"; readonly maxInFlight: number }
  /** Items packed into requests of at most `maxBatch`, sent one after another. */
  | { readonly kind: "batched"; readonly maxBatch: number };

export interface Call {
  readonly startMs: number;
  readonly endMs: number;
  readonly items: readonly number[];
}

export interface Timeline {
  readonly calls: readonly Call[];
  /** Requests the server received. */
  readonly requests: number;
  /** Time until the last response arrived. */
  readonly elapsedMs: number;
  /** Most requests waiting at the same moment. */
  readonly peakInFlight: number;
}

/** `items` in order, split into slices of at most `size`. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`batch size ${size}`);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const round = (ms: number) => Math.round(ms * 1000) / 1000;

/** When each call starts and ends if `ids` are fetched with `strategy` over `network`. */
export function timeline(
  ids: readonly number[],
  strategy: Strategy,
  network: FixedLatencyNetwork,
): Timeline {
  const cost = (items: number) => network.rttMs + network.serverMsPerItem * items;
  const calls: Call[] = [];
  if (strategy.kind === "concurrent") {
    if (!Number.isInteger(strategy.maxInFlight) || strategy.maxInFlight < 1)
      throw new RangeError(`maxInFlight ${strategy.maxInFlight}`);
    // Each slot sends its next request as soon as its previous response arrives.
    const freeAt = Array.from({ length: strategy.maxInFlight }, () => 0);
    for (const id of ids) {
      const slot = freeAt.indexOf(Math.min(...freeAt));
      const startMs = freeAt[slot]!;
      const endMs = round(startMs + cost(1));
      freeAt[slot] = endMs;
      calls.push({ startMs, endMs, items: [id] });
    }
  } else {
    const groups = strategy.kind === "one-by-one" ? chunk(ids, 1) : chunk(ids, strategy.maxBatch);
    let now = 0;
    for (const items of groups) {
      const endMs = round(now + cost(items.length));
      calls.push({ startMs: now, endMs, items });
      now = endMs;
    }
  }
  const elapsedMs = calls.reduce((max, call) => Math.max(max, call.endMs), 0);
  let peakInFlight = 0;
  for (const call of calls) {
    const waiting = calls.filter((c) => c.startMs <= call.startMs && c.endMs > call.startMs);
    peakInFlight = Math.max(peakInFlight, waiting.length);
  }
  return { calls, requests: calls.length, elapsedMs, peakInFlight };
}
