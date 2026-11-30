import { describe, expect, it } from "vitest";

import {
  classifyOutcome,
  crashPointsFor,
  MODES,
  outcomeTable,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type CrashPoint,
  type Mode,
  type Outcome,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import { Crash, FakeWorld, type FakeStep } from "@/snippets/transactional-outbox/fakes";
import {
  handleOnce,
  placeOrder,
  relayOnce,
  topicFor,
  type OutboxMessage,
} from "@/snippets/transactional-outbox/outbox";

const run = (mode: Mode, crashAfter: CrashPoint, idempotentConsumer = false) =>
  runScenario({ mode, crashAfter, pollIntervalMs: 1000, idempotentConsumer });

describe("transactional outbox simulation", () => {
  it("enumerates the crash points of each mode in step order", () => {
    expect(crashPointsFor("dual-write-commit-first")).toEqual([
      "none",
      "insert",
      "commit",
      "publish-direct",
      "consume",
      "commit-offset",
    ]);
    expect(crashPointsFor("dual-write-publish-first")).toEqual([
      "none",
      "insert",
      "publish-direct",
      "commit",
      "consume",
      "commit-offset",
    ]);
    expect(crashPointsFor("outbox-polling")).toEqual([
      "none",
      "insert",
      "commit",
      "poll",
      "publish",
      "mark-sent",
      "consume",
      "commit-offset",
    ]);
    expect(crashPointsFor("outbox-cdc")).toEqual([
      "none",
      "insert",
      "commit",
      "read-log",
      "publish",
      "store-position",
      "consume",
      "commit-offset",
    ]);
  });

  // The golden table: every crash point of every mode, with and without deduplication.
  const GOLDEN: Record<Mode, Record<"plain" | "idempotent", Outcome[]>> = {
    "dual-write-commit-first": {
      plain: ["consistent", "rolled-back", "lost", "consistent", "duplicate-applied", "consistent"],
      idempotent: [
        "consistent",
        "rolled-back",
        "lost",
        "consistent",
        "duplicate-ignored",
        "consistent",
      ],
    },
    "dual-write-publish-first": {
      plain: [
        "consistent",
        "rolled-back",
        "phantom",
        "consistent",
        "duplicate-applied",
        "consistent",
      ],
      idempotent: [
        "consistent",
        "rolled-back",
        "phantom",
        "consistent",
        "duplicate-ignored",
        "consistent",
      ],
    },
    "outbox-polling": {
      plain: [
        "consistent",
        "rolled-back",
        "consistent",
        "consistent",
        "duplicate-applied",
        "consistent",
        "duplicate-applied",
        "consistent",
      ],
      idempotent: [
        "consistent",
        "rolled-back",
        "consistent",
        "consistent",
        "duplicate-ignored",
        "consistent",
        "duplicate-ignored",
        "consistent",
      ],
    },
    "outbox-cdc": {
      plain: [
        "consistent",
        "rolled-back",
        "consistent",
        "consistent",
        "duplicate-applied",
        "consistent",
        "duplicate-applied",
        "consistent",
      ],
      idempotent: [
        "consistent",
        "rolled-back",
        "consistent",
        "consistent",
        "duplicate-ignored",
        "consistent",
        "duplicate-ignored",
        "consistent",
      ],
    },
  };

  it.each(MODES)("pins the outcome of every crash point in %s", (mode) => {
    const outcomes = (idempotent: boolean) =>
      outcomeTable(mode, 1000, idempotent).map((row) => row.outcome);
    expect(outcomes(false)).toEqual(GOLDEN[mode].plain);
    expect(outcomes(true)).toEqual(GOLDEN[mode].idempotent);
  });

  it("never loses or invents a message in the outbox modes", () => {
    for (const mode of ["outbox-polling", "outbox-cdc"] as const) {
      for (const idempotent of [false, true]) {
        const outcomes = outcomeTable(mode, 1000, idempotent).map((row) => row.outcome);
        expect(outcomes).not.toContain("lost");
        expect(outcomes).not.toContain("phantom");
      }
    }
  });

  it("dual write, commit first: a crash after COMMIT leaves the order without its message", () => {
    const trace = run("dual-write-commit-first", "commit");
    const last = trace.events.at(-1);
    expect(last?.state).toMatchObject({ order: "committed", topic: 0, deliveries: 0 });
    expect(trace.events.map((event) => event.kind)).toEqual(["insert", "commit", "crash"]);
  });

  it("dual write, publish first: the broker keeps the message of a rolled-back order", () => {
    const trace = run("dual-write-publish-first", "publish-direct");
    expect(trace.events.map((event) => event.kind)).toEqual([
      "insert",
      "publish-direct",
      "crash",
      "rollback",
      "consume",
      "commit-offset",
    ]);
    expect(trace.events.at(-1)?.state).toMatchObject({
      order: "rolled-back",
      topic: 1,
      applied: 1,
    });
  });

  it("polling relay: a crash between publish and mark-sent publishes the row again", () => {
    const trace = run("outbox-polling", "publish");
    const relay = trace.events
      .filter((event) => event.actor === "relay")
      .map((e) => `${e.at} ${e.kind}`);
    expect(relay).toEqual([
      "1400 poll", // first poll at 1000 ms, after COMMIT at 800 ms
      "1800 publish",
      "1800 crash",
      "3000 restart",
      "3400 poll", // the row is still unsent
      "3800 publish",
      "4200 mark-sent",
    ]);
    expect(trace.events.at(-1)?.state).toMatchObject({ topic: 2, deliveries: 2, applied: 2 });
  });

  it("CDC relay: a crash before the log position is stored reads the INSERT again", () => {
    const trace = run("outbox-cdc", "publish");
    expect(
      trace.events.filter((event) => event.kind === "read-log").map((event) => event.at),
    ).toEqual([
      1200,
      3200, // restart at 1600 + 1200 ms, then read again
    ]);
    expect(trace.events.at(-1)?.state.topic).toBe(2);
  });

  it("the polling interval sets how long a committed message waits", () => {
    const delay = (pollIntervalMs: number) =>
      runScenario({
        mode: "outbox-polling",
        crashAfter: "none",
        pollIntervalMs,
        idempotentConsumer: false,
      }).publishDelayMs;
    expect(delay(500)).toBe(1000); // COMMIT at 800 ms, poll from 1000 ms, publish at 1800 ms
    expect(delay(3000)).toBe(3000); // poll at 3000 ms, publish at 3800 ms
    expect(run("outbox-cdc", "none").publishDelayMs).toBe(800);
  });

  it("an idempotent consumer records the id and skips the second copy", () => {
    const trace = run("outbox-polling", "publish", true);
    expect(trace.events.filter((event) => event.kind === "skip-duplicate")).toHaveLength(1);
    expect(trace.events.at(-1)?.state).toMatchObject({
      deliveries: 2,
      applied: 1,
      processedIds: 1,
    });
  });

  it("shows who is down at each moment", () => {
    const trace = run("outbox-polling", "publish");
    expect(stateAt(trace, 2000).state.down).toEqual(["relay"]);
    expect(stateAt(trace, 3000).state.down).toEqual([]);
    expect(stateAt(trace, 0).index).toBe(-1);
  });

  it("replays the thumbnail run: relay crash, duplicate, skipped by the consumer", () => {
    const trace = runScenario(THUMBNAIL_SCENARIO.params);
    expect(trace.outcome).toBe("duplicate-ignored");
    expect(trace.endsAt).toBeLessThan(THUMBNAIL_SCENARIO.periodMs);
    const still = stateAt(trace, THUMBNAIL_SCENARIO.stillAtMs);
    expect(trace.events.some((event) => event.kind === "skip-duplicate")).toBe(true);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThanOrEqual(trace.endsAt); // outcome shown
    expect(still.state).toMatchObject({ topic: 2, applied: 1, deliveries: 2 });
  });
});

/* ---------- Cross-check: the TypeScript example on fakes gives the same outcomes ---------- */

const ORDER = { id: "o-1", customerId: "c-7", totalCents: 4200 };

/** Restarts a crashed process the way the model does; any other error fails the test. */
async function untilNoCrash(work: () => Promise<unknown>): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await work();
      return;
    } catch (error) {
      if (!(error instanceof Crash)) throw error;
    }
  }
}

async function consumeAll(world: FakeWorld, idempotent: boolean): Promise<void> {
  await untilNoCrash(async () => {
    while (world.committedOffset < world.topic.length) {
      const record = world.topic[world.committedOffset];
      if (!record) break;
      world.deliveries += 1;
      if (idempotent) {
        await handleOnce(world.consumerDb, record.message, async (tx, message) =>
          tx.recordEffect(message.id),
        );
      } else {
        await world.consumerDb.transaction(async (tx) => tx.recordEffect(record.message.id));
      }
      world.crashIfDue("consume");
      world.committedOffset += 1;
      world.crashIfDue("commit-offset");
    }
  });
}

/** Dual write in example form: the anti-pattern the outbox replaces. */
async function dualWrite(world: FakeWorld, publishFirst: boolean): Promise<void> {
  const message: OutboxMessage = {
    id: "m-1",
    aggregateType: "order",
    aggregateId: ORDER.id,
    type: "OrderCreated",
    payload: JSON.stringify(ORDER),
  };
  const publish = async () => {
    await world.publisher.publish(topicFor(message), message.aggregateId, message);
  };
  await world.orderDb.transaction(async (tx) => {
    await tx.insertOrder(ORDER);
    if (publishFirst) {
      world.crashIfDue("insert"); // the model's "insert" step ends before the publish
      await publish();
    }
  });
  if (!publishFirst) await publish();
}

/** The fake calls every broker write "publish"; the model calls the service's own one "publish-direct". */
const FAKE_STEP: Partial<Record<CrashPoint, FakeStep>> = {
  insert: "insert",
  commit: "commit",
  "publish-direct": "publish",
  poll: "poll",
  publish: "publish",
  "mark-sent": "mark-sent",
  consume: "consume",
  "commit-offset": "commit-offset",
};

async function runExample(
  mode: Mode,
  crashAfter: CrashPoint,
  idempotent: boolean,
): Promise<Outcome> {
  const world = new FakeWorld(FAKE_STEP[crashAfter]);
  try {
    if (mode === "outbox-polling") await placeOrder(world.orderDb, ORDER, () => "m-1");
    else await dualWrite(world, mode === "dual-write-publish-first");
  } catch (error) {
    // The service died; its request is gone, but anything it committed stays.
    if (!(error instanceof Crash)) throw error;
  }
  if (mode === "outbox-polling") await untilNoCrash(() => relayOnce(world.store, world.publisher));
  await consumeAll(world, idempotent);
  return classifyOutcome({
    orderCommitted: world.orders.has(ORDER.id),
    deliveries: world.deliveries,
    applied: world.applied.length,
  });
}

describe("the model agrees with the TypeScript example", () => {
  const modes = ["dual-write-commit-first", "dual-write-publish-first", "outbox-polling"] as const;
  const cases = modes.flatMap((mode) =>
    crashPointsFor(mode).flatMap((crashAfter) =>
      [false, true].map((idempotent) => [mode, crashAfter, idempotent] as const),
    ),
  );

  it.each(cases)("%s, crash after %s, idempotent %s", async (mode, crashAfter, idempotent) => {
    const expected = runScenario({
      mode,
      crashAfter,
      pollIntervalMs: 1000,
      idempotentConsumer: idempotent,
    }).outcome;
    expect(await runExample(mode, crashAfter, idempotent)).toBe(expected);
  });
});
