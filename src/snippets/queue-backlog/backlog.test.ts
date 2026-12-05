import { describe, expect, it } from "vitest";

import { BacklogQueue, drainTimeMs, littlesLaw } from "@/snippets/queue-backlog/backlog";

describe("queue backlog example", () => {
  it("applies Little's law to the AWS Builders' Library example", () => {
    expect(littlesLaw(100, 100)).toBe(10);
    expect(littlesLaw(100, 10_000)).toBe(1000);
  });

  it("drains a backlog only at the spare rate", () => {
    expect(drainTimeMs(200, 80, 100)).toBe(10_000);
    expect(drainTimeMs(200, 50, 100)).toBe(4_000);
    expect(drainTimeMs(200, 100, 100)).toBe(Infinity);
    expect(drainTimeMs(0, 120, 100)).toBe(0);
  });

  it("drops messages past the TTL before taking the oldest", () => {
    const expired: number[] = [];
    const queue = new BacklogQueue<number>({
      order: "fifo",
      ttlMs: 900,
      onExpired: (message) => expired.push(message.body),
    });
    for (let index = 0; index < 5; index++) queue.push(index, index * 300);
    expect(queue.take(1250)?.body).toBe(2);
    expect(expired).toEqual([0, 1]);
    expect(queue.length).toBe(2);
  });

  it("takes the newest message first in lifo order", () => {
    const queue = new BacklogQueue<string>({ order: "lifo" });
    queue.push("old", 0);
    queue.push("new", 1000);
    expect(queue.take(2000)?.body).toBe("new");
    expect(queue.oldestAgeMs(2000)).toBe(2000);
    expect(queue.take(2000)?.body).toBe("old");
    expect(queue.take(2000)).toBeUndefined();
  });

  it("keeps every message without a TTL", () => {
    const queue = new BacklogQueue<number>({ order: "fifo" });
    queue.push(1, 0);
    expect(queue.expire(3_600_000)).toEqual([]);
    expect(queue.length).toBe(1);
  });
});
