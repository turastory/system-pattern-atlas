import { describe, expect, it } from "vitest";

import {
  BoundedBuffer,
  Demand,
  maxThroughput,
  WindowedSubscriber,
} from "@/snippets/backpressure/backpressure";

describe("BoundedBuffer", () => {
  it("refuses items once it holds highWaterMark of them", () => {
    const buffer = new BoundedBuffer<number>(2);
    expect(buffer.offer(1)).toBe(true);
    expect(buffer.offer(2)).toBe(true);
    expect(buffer.isFull).toBe(true);
    expect(buffer.offer(3)).toBe(false);
    expect(buffer.take()).toBe(1);
    expect(buffer.offer(3)).toBe(true);
    expect(buffer.length).toBe(2);
  });

  it("needs a positive highWaterMark", () => {
    expect(() => new BoundedBuffer(0)).toThrow(RangeError);
  });
});

describe("Demand", () => {
  it("adds requests up and lets the producer send only that many", () => {
    const demand = new Demand();
    expect(demand.tryTake()).toBe(false);
    demand.request(2);
    demand.request(1);
    expect([demand.tryTake(), demand.tryTake(), demand.tryTake(), demand.tryTake()]).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("rejects request(0) and negative requests", () => {
    const demand = new Demand();
    expect(() => demand.request(0)).toThrow(RangeError);
    expect(() => demand.request(-1)).toThrow(RangeError);
  });

  it("treats a huge demand as unbounded", () => {
    const demand = new Demand();
    demand.request(Number.MAX_SAFE_INTEGER);
    demand.request(5);
    for (let i = 0; i < 1000; i += 1) demand.tryTake();
    expect(demand.pending).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("WindowedSubscriber", () => {
  it("keeps window items requested", () => {
    const demand = new Demand();
    const subscriber = new WindowedSubscriber(3, (n) => demand.request(n));
    subscriber.start();
    let sent = 0;
    while (demand.tryTake()) sent += 1;
    expect(sent).toBe(3);
    subscriber.onProcessed();
    expect(demand.pending).toBe(1);
  });
});

describe("maxThroughput", () => {
  it("is window per round trip", () => {
    expect(maxThroughput(8, 100)).toBe(80);
    expect(maxThroughput(2, 100)).toBe(20);
  });
});
