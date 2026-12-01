import { describe, expect, it } from "vitest";

import { Crash, FakeConsumerDb, FakePartition } from "@/snippets/idempotent-consumer/fakes";
import {
  applySnapshot,
  consume,
  creditPoints,
  processOnce,
  type Message,
} from "@/snippets/idempotent-consumer/idempotentConsumer";

const MESSAGES: Message[] = [
  { id: "m-1", accountId: "a-1", amountCents: 100, balanceCents: 100, version: 1 },
  { id: "m-2", accountId: "a-1", amountCents: 50, balanceCents: 150, version: 2 },
  { id: "m-3", accountId: "a-1", amountCents: 30, balanceCents: 180, version: 3 },
];

/** Consumes the partition, dying once right after the COMMIT of `crashOn`, then restarting. */
async function runWithCrash(
  db: FakeConsumerDb,
  partition: FakePartition,
  handle: (message: Message) => Promise<unknown>,
  crashOn: string | undefined,
) {
  let crashPending = crashOn;
  let current: string | undefined;
  db.afterCommit = () => {
    if (current !== undefined && current === crashPending) {
      crashPending = undefined;
      throw new Crash("commit");
    }
  };
  for (;;) {
    try {
      await consume(partition, async (message) => {
        current = message.id;
        return (await handle(message)) as "applied" | "duplicate";
      });
      return;
    } catch (error) {
      if (!(error instanceof Crash)) throw error;
      partition.restart();
    }
  }
}

describe("idempotent consumer", () => {
  it("without a record, a crash between COMMIT and ack applies the message twice", async () => {
    const db = new FakeConsumerDb();
    const partition = new FakePartition(MESSAGES);
    const plain = (message: Message) => db.transaction((tx) => creditPoints(tx, message));
    await runWithCrash(db, partition, plain, "m-2");
    expect(partition.deliveries).toBe(4);
    expect(db.balance("a-1")).toBe(230);
  });

  it("with processOnce the redelivered copy is skipped", async () => {
    const db = new FakeConsumerDb();
    const partition = new FakePartition(MESSAGES);
    const results: string[] = [];
    const once = async (message: Message) => {
      const result = await processOnce(db, "points", message, creditPoints);
      results.push(`${message.id}:${result}`);
      return result;
    };
    await runWithCrash(db, partition, once, "m-2");
    // The first m-2 committed, then the process died before returning or acking.
    expect(results).toEqual(["m-1:applied", "m-2:duplicate", "m-3:applied"]);
    expect(partition.deliveries).toBe(4);
    expect(db.balance("a-1")).toBe(180);
  });

  it("a crash before COMMIT leaves neither the id nor the effect", async () => {
    const db = new FakeConsumerDb();
    const failing = processOnce(db, "points", MESSAGES[0]!, async (tx, message) => {
      await creditPoints(tx, message);
      throw new Crash("credit");
    });
    await expect(failing).rejects.toThrow(Crash);
    expect(db.processed.size).toBe(0);
    expect(await processOnce(db, "points", MESSAGES[0]!, creditPoints)).toBe("applied");
    expect(db.balance("a-1")).toBe(100);
  });

  it("keeps ids per consumer", async () => {
    const db = new FakeConsumerDb();
    expect(await processOnce(db, "points", MESSAGES[0]!, creditPoints)).toBe("applied");
    expect(await processOnce(db, "audit", MESSAGES[0]!, async () => undefined)).toBe("applied");
    expect(await processOnce(db, "points", MESSAGES[0]!, creditPoints)).toBe("duplicate");
  });

  it("a conditional update needs no record and ignores repeats and older events", async () => {
    const db = new FakeConsumerDb();
    const partition = new FakePartition(MESSAGES);
    await runWithCrash(db, partition, (message) => applySnapshot(db, message), "m-2");
    expect(db.balance("a-1")).toBe(180);
    // An older event arriving late (as SQS standard queues may deliver) changes nothing.
    expect(await applySnapshot(db, MESSAGES[0]!)).toBe("duplicate");
    expect(db.balance("a-1")).toBe(180);
    expect(db.processed.size).toBe(0);
  });

  it("forgets ids after the retention, after which a copy is applied again", async () => {
    let now = 0;
    const db = new FakeConsumerDb(() => now);
    await processOnce(db, "points", MESSAGES[0]!, creditPoints);
    now = 1000;
    expect(await db.purgeOlderThan(2000)).toBe(0);
    now = 2500;
    expect(await db.purgeOlderThan(2000)).toBe(1);
    expect(await processOnce(db, "points", MESSAGES[0]!, creditPoints)).toBe("applied");
    expect(db.balance("a-1")).toBe(200);
  });

  it("acks only after the handler returns", async () => {
    const partition = new FakePartition(MESSAGES);
    const committedSeen: number[] = [];
    await consume(partition, async () => {
      committedSeen.push(partition.committed);
      return "applied";
    });
    expect(committedSeen).toEqual([0, 1, 2]);
    expect(partition.committed).toBe(3);
  });
});
