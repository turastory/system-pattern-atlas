import { describe, expect, it } from "vitest";

import { chunk, timeline } from "@/snippets/chatty-io/chattyCalls";

const NETWORK = { rttMs: 2, serverMsPerItem: 0.1 };
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("chunk", () => {
  it("keeps the order and the size limit", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
    expect(() => chunk([1], 0)).toThrow(RangeError);
  });
});

describe("timeline over a fixed-latency network", () => {
  it("pays one round trip per item when calls go one by one", () => {
    const run = timeline(ids(100), { kind: "one-by-one" }, NETWORK);
    expect(run).toMatchObject({ requests: 100, elapsedMs: 210, peakInFlight: 1 });
    expect(run.calls[1]!.startMs).toBe(run.calls[0]!.endMs);
  });

  it("overlaps the waits when calls go concurrently, but sends as many requests", () => {
    const run = timeline(ids(100), { kind: "concurrent", maxInFlight: 10 }, NETWORK);
    expect(run).toMatchObject({ requests: 100, elapsedMs: 21, peakInFlight: 10 });
  });

  it("pays one round trip per batch", () => {
    expect(timeline(ids(100), { kind: "batched", maxBatch: 100 }, NETWORK)).toMatchObject({
      requests: 1,
      elapsedMs: 12,
      peakInFlight: 1,
    });
    expect(timeline(ids(100), { kind: "batched", maxBatch: 25 }, NETWORK)).toMatchObject({
      requests: 4,
      elapsedMs: 18,
    });
  });

  it("grows with the item count only in the per-item strategies", () => {
    const at = (n: number, maxBatch: number) =>
      timeline(ids(n), { kind: "batched", maxBatch }, NETWORK).requests;
    expect([10, 100, 1000].map((n) => at(n, 1))).toEqual([10, 100, 1000]);
    expect([10, 100, 1000].map((n) => at(n, 1000))).toEqual([1, 1, 1]);
  });
});
