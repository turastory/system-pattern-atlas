import { describe, expect, it } from "vitest";

import {
  consumerOutcomeTable,
  CRASH_OFFSET,
  GAP_CRASH,
  inFlightAt,
  ORDERS,
  RESTART_MS,
  runConsumer,
  runProducer,
  stateAt,
  STEP_MS,
  THUMBNAIL_SCENARIO,
  type CommitMode,
  type ConsumerParams,
  type CrashPoint,
} from "@/entities/pattern/catalog/delivery-semantics/simulation";
import {
  PartitionLog,
  processAtLeastOnce,
  processAtMostOnce,
  processExactlyOnceInKafka,
  type InputRecord,
  type PartitionConsumer,
  type TransactionalProducer,
} from "@/snippets/delivery-semantics/deliverySemantics";

describe("delivery semantics simulation: consumer", () => {
  it("pins every commit order and crash point", () => {
    expect(consumerOutcomeTable()).toEqual([
      {
        mode: "commit-before-process",
        crashAt: "none",
        outcome: "exactly-once",
        emailRepeated: false,
      },
      {
        mode: "commit-before-process",
        crashAt: "after-commit",
        outcome: "lost",
        emailRepeated: false,
      },
      {
        mode: "commit-before-process",
        crashAt: "after-process",
        outcome: "exactly-once",
        emailRepeated: false,
      },
      {
        mode: "commit-after-process",
        crashAt: "none",
        outcome: "exactly-once",
        emailRepeated: false,
      },
      {
        mode: "commit-after-process",
        crashAt: "after-commit",
        outcome: "exactly-once",
        emailRepeated: false,
      },
      {
        mode: "commit-after-process",
        crashAt: "after-process",
        outcome: "duplicated",
        emailRepeated: true,
      },
      { mode: "transactional", crashAt: "none", outcome: "exactly-once", emailRepeated: false },
      {
        mode: "transactional",
        crashAt: "after-commit",
        outcome: "exactly-once",
        emailRepeated: false,
      },
      {
        mode: "transactional",
        crashAt: "after-process",
        outcome: "exactly-once",
        emailRepeated: true,
      },
    ]);
  });

  it("loses o-2 when the offset was committed before processing", () => {
    const trace = runConsumer({ mode: "commit-before-process", crashAt: "after-commit" });
    expect(trace.final.visibleReceipts).toEqual(["o-1", "o-3"]);
    expect(trace.final.emails).toEqual(["o-1", "o-3"]);
    const restart = trace.events.find((event) => event.kind === "restart");
    expect(restart?.state.committedOffset).toBe(CRASH_OFFSET + 1);
  });

  it("writes o-2 twice when it processed before committing", () => {
    const trace = runConsumer({ mode: "commit-after-process", crashAt: "after-process" });
    expect(trace.final.visibleReceipts).toEqual(["o-1", "o-2", "o-2", "o-3"]);
    expect(trace.final.counters.polls).toBe(4);
  });

  it("aborts the open transaction on restart, so read_committed sees one receipt but two emails", () => {
    const trace = runConsumer({ mode: "transactional", crashAt: "after-process" });
    expect(trace.final.output.map((record) => [record.order, record.transaction])).toEqual([
      ["o-1", "committed"],
      ["o-2", "aborted"],
      ["o-2", "committed"],
      ["o-3", "committed"],
    ]);
    expect(trace.final.visibleReceipts).toEqual(ORDERS);
    expect(trace.final.emails).toEqual(["o-1", "o-2", "o-2", "o-3"]);
    expect(trace.final.counters.aborts).toBe(1);
  });

  it("holds an open transaction's receipt back from read_committed until it commits", () => {
    const trace = runConsumer({ mode: "transactional", crashAt: "none" });
    const processed = trace.events.find((event) => event.kind === "process" && event.offset === 0);
    expect(processed?.state.output).toEqual([{ offset: 0, order: "o-1", transaction: "open" }]);
    expect(processed?.state.visibleReceipts).toEqual([]);
    const committed = trace.events.find((event) => event.kind === "commit" && event.offset === 0);
    expect(committed?.state.visibleReceipts).toEqual(["o-1"]);
  });

  it("restarts RESTART_MS after the crash, from the committed offset", () => {
    const trace = runConsumer({ mode: "commit-after-process", crashAt: "after-process" });
    const crash = trace.events.find((event) => event.kind === "crash");
    const restart = trace.events.find((event) => event.kind === "restart");
    expect((restart?.at ?? 0) - (crash?.at ?? 0)).toBe(RESTART_MS);
    const repoll = trace.events.filter((event) => event.kind === "poll" && event.offset === 1);
    expect(repoll).toHaveLength(2);
  });

  it("replays the thumbnail: the same gap crash loses o-2 on the left and doubles it on the right", () => {
    const [left, right] = THUMBNAIL_SCENARIO.lanes.map((lane) => runConsumer(lane));
    expect(THUMBNAIL_SCENARIO.lanes.map((lane) => lane.crashAt)).toEqual([
      GAP_CRASH["commit-before-process"],
      GAP_CRASH["commit-after-process"],
    ]);
    expect(left?.outcome).toBe("lost");
    expect(right?.outcome).toBe("duplicated");
    for (const trace of [left, right]) {
      expect(trace?.endsAt).toBeLessThanOrEqual(THUMBNAIL_SCENARIO.stillAtMs);
      expect(THUMBNAIL_SCENARIO.stillAtMs).toBeLessThan(THUMBNAIL_SCENARIO.periodMs);
    }
    // The crash happens at the same moment in both lanes.
    const crashAt = (trace: typeof left) => trace?.events.find((e) => e.kind === "crash")?.at;
    expect(crashAt(left)).toBe(crashAt(right));
    expect(stateAt(left!, THUMBNAIL_SCENARIO.stillAtMs).state.visibleReceipts).toEqual([
      "o-1",
      "o-3",
    ]);
  });
});

describe("delivery semantics simulation: producer", () => {
  it("writes p-1 twice when the ack is lost and idempotence is off", () => {
    const trace = runProducer({ enableIdempotence: false, fault: "ack-lost" });
    expect(trace.final.log).toEqual(["p-1", "p-1", "p-2"]);
    expect(trace.final.counters).toEqual({
      sends: 3,
      retries: 1,
      appended: 3,
      duplicatesDropped: 0,
      acksLost: 1,
    });
  });

  it("drops the resend by sequence number when idempotence is on", () => {
    const trace = runProducer({ enableIdempotence: true, fault: "ack-lost" });
    expect(trace.final.log).toEqual(["p-1", "p-2"]);
    expect(trace.final.acked).toEqual(["p-1", "p-2"]);
    expect(trace.events.map((event) => [event.kind, event.record, event.sequence])).toEqual([
      ["append", "p-1", 0],
      ["ack-lost", "p-1", 0],
      ["timeout", "p-1", 0],
      ["duplicate", "p-1", 0],
      ["ack", "p-1", 0],
      ["append", "p-2", 1],
      ["ack", "p-2", 1],
    ]);
  });

  it("sends each record once without a fault", () => {
    for (const enableIdempotence of [false, true]) {
      const trace = runProducer({ enableIdempotence, fault: "none" });
      expect(trace.final.log).toEqual(["p-1", "p-2"]);
      expect(trace.final.counters.retries).toBe(0);
    }
  });

  it("draws the resend in flight after request.timeout.ms", () => {
    const trace = runProducer({ enableIdempotence: true, fault: "ack-lost" });
    const timeout = trace.events.find((event) => event.kind === "timeout");
    const flying = inFlightAt(trace, (timeout?.at ?? 0) + STEP_MS / 2);
    expect(flying.map((event) => event.kind)).toEqual(["duplicate"]);
  });
});

/*
 * Cross-check: the three loops of the TypeScript example, run on fakes in the simulation's order
 * with the same crash, end with the same receipts and emails as the model.
 */
class Crash extends Error {}

interface World {
  readonly input: readonly InputRecord[];
  committed: number;
  readonly output: PartitionLog;
  readonly emails: string[];
  transactions: number;
}

function consumerFor(world: World, crashAfterCommit: boolean): PartitionConsumer {
  let position = world.committed;
  return {
    poll: () => Promise.resolve(world.input[position++]),
    commitSync: (nextOffset) => {
      world.committed = nextOffset;
      if (crashAfterCommit && nextOffset === CRASH_OFFSET + 1) throw new Crash();
      return Promise.resolve();
    },
  };
}

function producerFor(world: World, crashAfterCommit: boolean): TransactionalProducer {
  let open: string | undefined;
  let offsets: number | undefined;
  return {
    beginTransaction: () => {
      world.transactions += 1;
      open = `txn-${world.transactions}`;
    },
    send: (value) => {
      world.output.append(value, undefined, open);
      return Promise.resolve();
    },
    sendOffsetsToTransaction: (nextOffset) => {
      offsets = nextOffset;
      return Promise.resolve();
    },
    commitTransaction: () => {
      if (open) world.output.endTransaction(open, "committed");
      if (offsets !== undefined) world.committed = offsets;
      open = undefined;
      if (crashAfterCommit && offsets === CRASH_OFFSET + 1) throw new Crash();
      return Promise.resolve();
    },
    abortTransaction: () => {
      if (open) world.output.endTransaction(open, "aborted");
      open = undefined;
      return Promise.resolve();
    },
  };
}

async function runExample(mode: CommitMode, crashAt: CrashPoint) {
  const world: World = {
    input: ORDERS.map((value, offset) => ({ offset, value })),
    committed: 0,
    output: new PartitionLog(),
    emails: [],
    transactions: 0,
  };
  let crashPending = crashAt !== "none";
  for (let run = 0; run < 2; run += 1) {
    const crashNow = crashPending;
    const consumer = consumerFor(
      world,
      crashNow && crashAt === "after-commit" && mode !== "transactional",
    );
    const producer = producerFor(world, crashNow && crashAt === "after-commit");
    let lastTransaction = "";
    const handle = async (record: InputRecord, send: (value: string) => Promise<void>) => {
      await send(record.value);
      world.emails.push(record.value);
      lastTransaction = `txn-${world.transactions}`;
      if (crashNow && crashAt === "after-process" && record.offset === CRASH_OFFSET)
        throw new Crash();
    };
    const writeDirect = (value: string) => {
      world.output.append(value);
      return Promise.resolve();
    };
    try {
      for (;;) {
        const more =
          mode === "transactional"
            ? await processExactlyOnceInKafka(consumer, producer, handle)
            : mode === "commit-before-process"
              ? await processAtMostOnce(consumer, (record) => handle(record, writeDirect))
              : await processAtLeastOnce(consumer, (record) => handle(record, writeDirect));
        if (!more) break;
      }
      break;
    } catch (error) {
      if (!(error instanceof Crash)) throw error;
      crashPending = false;
      // processExactlyOnceInKafka aborted on the way out; a real crash leaves the transaction
      // open until initTransactions aborts it. Either way it ends aborted.
      if (mode === "transactional" && lastTransaction)
        expect(world.output.transactionState(lastTransaction)).not.toBe("open");
    }
  }
  return {
    receipts: world.output.read("read_committed").map((record) => record.value),
    emails: world.emails,
  };
}

describe("delivery semantics simulation against the TypeScript example", () => {
  const cases: [CommitMode, CrashPoint][] = [
    ["commit-before-process", "after-commit"],
    ["commit-before-process", "none"],
    ["commit-after-process", "after-process"],
    ["commit-after-process", "after-commit"],
    ["transactional", "after-process"],
    ["transactional", "after-commit"],
  ];
  it.each(cases)("%s crashing %s ends the same", async (mode, crashAt) => {
    const params: ConsumerParams = { mode, crashAt };
    const model = runConsumer(params).final;
    expect(await runExample(mode, crashAt)).toEqual({
      receipts: model.visibleReceipts,
      emails: model.emails,
    });
  });
});
