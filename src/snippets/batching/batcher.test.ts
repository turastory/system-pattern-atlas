import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Batcher } from "@/snippets/batching/batcher";

function setup(options: { maxBatchSize?: number; maxWaitMs?: number } = {}) {
  const calls: number[][] = [];
  const batcher = new Batcher<number, string>(async (keys) => {
    calls.push([...keys]);
    return keys.map((key) => (key < 0 ? new Error(`no item ${key}`) : `item ${key}`));
  }, options);
  return { batcher, calls };
}

describe("Batcher", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends loads from one loop as one call, asking for a repeated key once", async () => {
    const { batcher, calls } = setup();
    const values = await Promise.all([1, 2, 3, 2].map((id) => batcher.load(id)));
    expect(values).toEqual(["item 1", "item 2", "item 3", "item 2"]);
    expect(calls).toEqual([[1, 2, 3]]);
  });

  it("does not merge loads from separate events without a wait window", async () => {
    const { batcher, calls } = setup();
    const first = batcher.load(1);
    await vi.advanceTimersByTimeAsync(1);
    const second = batcher.load(2);
    await vi.advanceTimersByTimeAsync(1);
    await Promise.all([first, second]);
    expect(calls).toEqual([[1], [2]]);
  });

  it("waits maxWaitMs from the first key, and sends early at maxBatchSize", async () => {
    const { batcher, calls } = setup({ maxWaitMs: 10, maxBatchSize: 3 });
    const loads = [batcher.load(1)];
    await vi.advanceTimersByTimeAsync(4);
    loads.push(batcher.load(2));
    await vi.advanceTimersByTimeAsync(5);
    expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toEqual([[1, 2]]);
    loads.push(batcher.load(3), batcher.load(4), batcher.load(5));
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toEqual([
      [1, 2],
      [3, 4, 5],
    ]);
    await Promise.all(loads);
    expect(batcher.batchSizes).toEqual([2, 3]);
  });

  it("fails one key for an Error slot and every key for a failed call", async () => {
    const { batcher } = setup();
    const [good, bad] = [batcher.load(1), batcher.load(-1)];
    await expect(good).resolves.toBe("item 1");
    await expect(bad).rejects.toThrow("no item -1");

    const failing = new Batcher<number, string>(() => Promise.reject(new Error("db down")));
    const both = [failing.load(1), failing.load(2)];
    for (const load of both) await expect(load).rejects.toThrow("db down");
  });

  it("rejects the batch when loadMany returns the wrong number of values", async () => {
    const batcher = new Batcher<number, string>(async () => ["only one"]);
    const loads = [batcher.load(1), batcher.load(2)];
    for (const load of loads) await expect(load).rejects.toThrow("1 values for 2 keys");
  });
});
