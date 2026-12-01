import { describe, expect, it } from "vitest";

import {
  FifoQueue,
  pollOnce,
  type FailedAttempt,
} from "@/snippets/dead-letter-queue/deadLetterQueue";

const VISIBILITY = 30;

function queues(maxReceiveCount?: number) {
  const dlq = new FifoQueue("orders-dlq.fifo", VISIBILITY);
  const source = new FifoQueue(
    "orders.fifo",
    VISIBILITY,
    maxReceiveCount === undefined ? undefined : { deadLetterTarget: dlq, maxReceiveCount },
  );
  return { source, dlq };
}

describe("FifoQueue", () => {
  it("returns nothing from a group while its earlier message is in flight", () => {
    const { source } = queues();
    source.send("a-1", "a", 0);
    source.send("a-2", "a", 0);
    source.send("b-1", "b", 0);
    expect(source.receive(1).received?.message.body).toBe("a-1");
    // Group a is blocked; group b is not.
    expect(source.receive(2).received?.message.body).toBe("b-1");
    expect(source.receive(3).received).toBeUndefined();
    // After the visibility timeout a-1 comes back, still ahead of a-2.
    const again = source.receive(1 + VISIBILITY);
    expect(again.received?.message).toMatchObject({ body: "a-1", receiveCount: 2 });
  });

  it("moves a message on the receive after maxReceiveCount and returns the next one", () => {
    const { source, dlq } = queues(2);
    source.send("bad", "g", 0);
    source.send("next", "g", 0);
    source.receive(0);
    source.receive(VISIBILITY);
    const third = source.receive(2 * VISIBILITY);
    expect(third.movedToDeadLetter.map((m) => [m.body, m.receiveCount])).toEqual([["bad", 2]]);
    expect(third.received?.message.body).toBe("next");
    expect(dlq.messages(2 * VISIBILITY)).toMatchObject([
      { body: "bad", deadLetterQueueSource: "orders.fifo", sentAt: 2 * VISIBILITY },
    ]);
    expect(dlq.visibleCount(2 * VISIBILITY)).toBe(1);
  });

  it("ignores a stale receipt handle", () => {
    const { source } = queues();
    source.send("slow", "g", 0);
    const first = source.receive(0).received!;
    source.receive(VISIBILITY); // received again by another consumer
    expect(source.delete(first.receiptHandle)).toBe(false);
  });

  it("redrives as new messages behind what the destination already holds", () => {
    const { source, dlq } = queues(1);
    source.send("bad", "g", 0);
    source.send("later", "g", 0);
    source.receive(0);
    source.receive(VISIBILITY); // moves "bad", returns "later" (left in flight)
    const ids = dlq.startMessageMoveTask(source, 100);
    expect(ids).toEqual(["orders.fifo#3"]);
    expect(source.messages(100).map((m) => [m.body, m.receiveCount])).toEqual([
      ["later", 1],
      ["bad", 0],
    ]);
    expect(dlq.messages(100)).toEqual([]);
  });
});

describe("pollOnce", () => {
  it("deletes on success, leaves a failure for the redrive policy and logs it", async () => {
    const { source, dlq } = queues(2);
    source.send("ok", "g", 0);
    source.send("bad", "g", 0);
    const logged: FailedAttempt[] = [];
    const handle = (body: string) =>
      body === "bad" ? Promise.reject(new Error("schema mismatch")) : Promise.resolve();

    expect((await pollOnce(source, handle, 0, (a) => logged.push(a))).result).toBe("processed");
    expect((await pollOnce(source, handle, 1, (a) => logged.push(a))).result).toBe("failed");
    expect((await pollOnce(source, handle, 2, (a) => logged.push(a))).result).toBe("empty");
    expect((await pollOnce(source, handle, 1 + VISIBILITY, (a) => logged.push(a))).result).toBe(
      "failed",
    );
    const last = await pollOnce(source, handle, 1 + 2 * VISIBILITY, (a) => logged.push(a));
    expect(last.result).toBe("empty");
    expect(last.moved.map((m) => m.body)).toEqual(["bad"]);

    expect(logged).toEqual([
      {
        messageId: "orders.fifo#2",
        messageGroupId: "g",
        receiveCount: 1,
        error: "schema mismatch",
      },
      {
        messageId: "orders.fifo#2",
        messageGroupId: "g",
        receiveCount: 2,
        error: "schema mismatch",
      },
    ]);
    expect(dlq.messages(0).map((m) => m.body)).toEqual(["bad"]);
  });
});
