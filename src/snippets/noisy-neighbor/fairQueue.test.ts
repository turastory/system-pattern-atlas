import { describe, expect, it } from "vitest";

import { dealHand, FairQueueSet, flowHash } from "@/snippets/noisy-neighbor/fairQueue";

const config = { queues: 8, handSize: 2, queueLengthLimit: 2, concurrencyLimit: 1 };

describe("dealHand", () => {
  // Expected hands come from Kubernetes' shufflesharding.Dealer (k8s.io/apiserver v0.37.3).
  it("deals the same cards as Kubernetes", () => {
    expect(dealHand(123456789n, 128, 4)).toEqual([21, 69, 35, 62]);
    expect(dealHand(18446744073709551615n, 2048, 4)).toEqual([2047, 511, 1543, 534]);
    expect(dealHand(flowHash("tenant-a"), 64, 8)).toEqual([59, 49, 10, 18, 5, 34, 17, 44]);
  });

  it("never deals a card twice", () => {
    for (let hash = 0n; hash < 500n; hash += 1n)
      expect(new Set(dealHand(hash * 7919n, 8, 4)).size).toBe(4);
  });
});

describe("flowHash", () => {
  it("is 64-bit FNV-1a", () => {
    expect(flowHash("")).toBe(0xcbf29ce484222325n);
    expect(flowHash("tenant-a")).toBe(14046587775414411003n);
  });
});

describe("FairQueueSet", () => {
  it("runs a request at once while a seat is free, then queues", () => {
    const set = new FairQueueSet<string>(config);
    expect(set.admit("tenant-a", "a1").admission).toBe("running");
    expect(set.admit("tenant-a", "a2").admission).toBe("queued");
    expect(set.seatsInUse).toBe(1);
  });

  it("puts a flow's requests only in its own hand, shortest queue first", () => {
    const set = new FairQueueSet<string>(config);
    set.admit("tenant-a", "a0");
    const queues = [1, 2, 3].map((i) => set.admit("tenant-a", `a${i}`).queue);
    expect(new Set(queues)).toEqual(new Set(set.hand("tenant-a")));
    expect(set.queues.map((queue) => queue.length).toSorted()).toEqual([0, 0, 0, 0, 0, 0, 1, 2]);
  });

  it("rejects when every seat is taken and the chosen queue is full", () => {
    const set = new FairQueueSet<string>({ ...config, handSize: 1 });
    set.admit("tenant-a", "a0");
    set.admit("tenant-a", "a1");
    set.admit("tenant-a", "a2");
    expect(set.admit("tenant-a", "a3").admission).toBe("rejected");
    // tenant-c hashes to another queue, so it still gets in line.
    expect(set.admit("tenant-c", "c1").admission).toBe("queued");
  });

  it("gives freed seats to the non-empty queues in turn", () => {
    const set = new FairQueueSet<string>({ ...config, queueLengthLimit: 10 });
    set.admit("tenant-a", "a0");
    for (const name of ["a1", "a2", "a3"]) set.admit("tenant-a", name);
    set.admit("tenant-c", "c1");
    const order = [set.finish(), set.finish(), set.finish()].flat();
    // tenant-c's single request is served before tenant-a's third, though it came last.
    expect(order.indexOf("c1")).toBeLessThan(2);
  });
});
