import { describe, expect, it } from "vitest";

import {
  PartitionLog,
  processAtLeastOnce,
  processAtMostOnce,
  processExactlyOnceInKafka,
  type InputRecord,
  type PartitionConsumer,
  type TransactionalProducer,
} from "@/snippets/delivery-semantics/deliverySemantics";

const INPUT: readonly InputRecord[] = [
  { offset: 0, value: "o-1" },
  { offset: 1, value: "o-2" },
];

/** A consumer over INPUT that starts at the group's committed offset. */
function consumer(group: { committed: number }): PartitionConsumer {
  let position = group.committed;
  return {
    poll: () => Promise.resolve(INPUT[position++]),
    commitSync: (nextOffset) => {
      group.committed = nextOffset;
      return Promise.resolve();
    },
  };
}

const crashOn = (value: string, done: string[]) => (record: InputRecord) => {
  if (record.value === value) return Promise.reject(new Error("process killed"));
  done.push(record.value);
  return Promise.resolve();
};

describe("processAtMostOnce", () => {
  it("skips a record whose processing failed after the commit", async () => {
    const group = { committed: 0 };
    const done: string[] = [];
    await processAtMostOnce(consumer(group), crashOn("o-1", done)).catch(() => undefined);
    // Restart: a new consumer resumes from the committed offset.
    while (await processAtMostOnce(consumer(group), crashOn("none", done)));
    expect(done).toEqual(["o-2"]);
  });
});

describe("processAtLeastOnce", () => {
  it("handles a record again when the commit never happened", async () => {
    const group = { committed: 0 };
    const done: string[] = [];
    const handleThenCrash = (record: InputRecord) => {
      done.push(record.value);
      return Promise.reject(new Error("killed before commitSync"));
    };
    await processAtLeastOnce(consumer(group), handleThenCrash).catch(() => undefined);
    expect(group.committed).toBe(0);
    const restarted = consumer(group);
    while (await processAtLeastOnce(restarted, crashOn("none", done)));
    expect(done).toEqual(["o-1", "o-1", "o-2"]);
  });
});

/** A transactional producer writing to `output`; offsets reach the group only on commit. */
function producer(output: PartitionLog, group: { committed: number }): TransactionalProducer {
  let transactions = 0;
  let open: string | undefined;
  let offsets: number | undefined;
  return {
    beginTransaction: () => {
      transactions += 1;
      open = `t-${transactions}`;
    },
    send: (value) => {
      output.append(value, undefined, open);
      return Promise.resolve();
    },
    sendOffsetsToTransaction: (nextOffset) => {
      offsets = nextOffset;
      return Promise.resolve();
    },
    commitTransaction: () => {
      if (open) output.endTransaction(open, "committed");
      if (offsets !== undefined) group.committed = offsets;
      open = undefined;
      return Promise.resolve();
    },
    abortTransaction: () => {
      if (open) output.endTransaction(open, "aborted");
      open = undefined;
      return Promise.resolve();
    },
  };
}

describe("processExactlyOnceInKafka", () => {
  it("leaves one visible output per record, but repeats work outside the transaction", async () => {
    const group = { committed: 0 };
    const output = new PartitionLog();
    const emails: string[] = [];
    let fail = true;
    const handle = async (record: InputRecord, send: (value: string) => Promise<void>) => {
      await send(`receipt ${record.value}`);
      emails.push(record.value);
      if (fail) {
        fail = false;
        throw new Error("killed before commitTransaction");
      }
    };
    const tx = producer(output, group);
    await expect(processExactlyOnceInKafka(consumer(group), tx, handle)).rejects.toThrow();
    expect(group.committed).toBe(0);
    const restarted = consumer(group);
    while (await processExactlyOnceInKafka(restarted, tx, handle));

    expect(output.read("read_committed").map((record) => record.value)).toEqual([
      "receipt o-1",
      "receipt o-2",
    ]);
    // A read_uncommitted consumer also sees the aborted copy.
    expect(output.read("read_uncommitted")).toHaveLength(3);
    expect(emails).toEqual(["o-1", "o-1", "o-2"]);
  });
});

describe("PartitionLog", () => {
  it("acknowledges a resent batch without writing it again", () => {
    const log = new PartitionLog();
    expect(log.append("p-1", { producerId: 7, sequence: 0 })).toBe("appended");
    expect(log.append("p-1", { producerId: 7, sequence: 0 })).toBe("duplicate");
    expect(log.append("p-2", { producerId: 7, sequence: 1 })).toBe("appended");
    expect(log.read("read_uncommitted").map((record) => record.value)).toEqual(["p-1", "p-2"]);
  });

  it("appends every resend when the producer is not idempotent", () => {
    const log = new PartitionLog();
    log.append("p-1");
    log.append("p-1");
    expect(log.read("read_uncommitted")).toHaveLength(2);
  });

  it("rejects a gap in the sequence", () => {
    const log = new PartitionLog();
    log.append("p-1", { producerId: 7, sequence: 0 });
    expect(() => log.append("p-3", { producerId: 7, sequence: 2 })).toThrow(
      "OutOfOrderSequenceException",
    );
  });

  it("keeps sequences per producer id", () => {
    const log = new PartitionLog();
    log.append("a", { producerId: 1, sequence: 0 });
    expect(log.append("b", { producerId: 2, sequence: 0 })).toBe("appended");
  });

  it("holds read_committed readers at the first open transaction", () => {
    const log = new PartitionLog();
    log.append("before");
    log.append("in-txn", undefined, "t-1");
    log.append("after");
    expect(log.read("read_committed").map((record) => record.value)).toEqual(["before"]);
    log.endTransaction("t-1", "aborted");
    expect(log.read("read_committed").map((record) => record.value)).toEqual(["before", "after"]);
    // A marker can't be rewritten.
    log.endTransaction("t-1", "committed");
    expect(log.transactionState("t-1")).toBe("aborted");
  });
});
