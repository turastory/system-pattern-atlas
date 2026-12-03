import { describe, expect, it } from "vitest";

import {
  acceptableBacklogPerConsumer,
  desiredConsumers,
  LevelingQueue,
} from "@/snippets/queue-based-load-leveling/loadLeveling";

describe("LevelingQueue", () => {
  it("hands out messages oldest first and reports how long the oldest waited", () => {
    const queue = new LevelingQueue<string>();
    queue.publish("a", 0);
    queue.publish("b", 100);
    expect(queue.oldestAgeMs(250)).toBe(250);
    expect(queue.take()?.body).toBe("a");
    expect(queue.oldestAgeMs(250)).toBe(150);
  });

  it("grows without limit when it has no maxLength", () => {
    const queue = new LevelingQueue<number>();
    for (let i = 0; i < 10_000; i += 1) expect(queue.publish(i, 0)).toBe("ack");
    expect(queue.length).toBe(10_000);
  });

  it("nacks new messages once full, like x-overflow reject-publish", () => {
    const queue = new LevelingQueue<number>(2);
    expect([queue.publish(1, 0), queue.publish(2, 0), queue.publish(3, 0)]).toEqual([
      "ack",
      "ack",
      "nack",
    ]);
    queue.take();
    expect(queue.publish(4, 0)).toBe("ack");
    expect(queue.length).toBe(2);
  });

  it("needs a non-negative integer maxLength", () => {
    expect(() => new LevelingQueue(-1)).toThrow(RangeError);
  });
});

describe("desiredConsumers", () => {
  it("follows the AWS example: 10 s latency at 0.1 s per message is 100 per instance", () => {
    expect(acceptableBacklogPerConsumer(10_000, 100)).toBe(100);
    // 1500 messages at 100 per instance: 15 instances, 5 more than the 10 running.
    expect(desiredConsumers(1500, 100, 1, 50)).toBe(15);
  });

  it("stays between min and max", () => {
    expect(desiredConsumers(0, 10, 2, 4)).toBe(2);
    expect(desiredConsumers(1000, 10, 2, 4)).toBe(4);
  });
});
