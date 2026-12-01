import { describe, expect, it } from "vitest";

import {
  crashPointsFor,
  DEFAULT_PARAMS,
  EXPECTED_BALANCE,
  MESSAGES,
  MODES,
  outcomeTable,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type CrashPoint,
  type Mode,
  type Outcome,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import { Crash, FakeConsumerDb, FakePartition } from "@/snippets/idempotent-consumer/fakes";
import {
  applySnapshot,
  consume,
  creditPoints,
  processOnce,
  type Message,
} from "@/snippets/idempotent-consumer/idempotentConsumer";

const run = (mode: Mode, overrides: Partial<SimulationParams> = {}) =>
  runScenario({ ...DEFAULT_PARAMS, mode, ...overrides });

const kinds = (trace: Trace) =>
  trace.events.map((e) => `${e.at} ${e.kind}${e.offset === undefined ? "" : `@${e.offset}`}`);

describe("idempotent consumer simulation", () => {
  it("enumerates the crash points of each mode in step order", () => {
    expect(crashPointsFor("none")).toEqual(["none", "apply", "ack"]);
    expect(crashPointsFor("dedup-after-commit")).toEqual(["none", "apply", "record", "ack"]);
  });

  // The golden table: every crash point of every mode, crash on m-2, ids kept long enough.
  const GOLDEN: Record<Mode, Outcome[]> = {
    none: ["applied-once", "applied-twice", "applied-once"],
    "dedup-table": ["applied-once", "applied-once", "applied-once"],
    "dedup-after-commit": ["applied-once", "applied-twice", "applied-once", "applied-once"],
    "conditional-update": ["applied-once", "applied-once", "applied-once"],
  };

  it.each(MODES)("pins the outcome of every crash point in %s", (mode) => {
    expect(outcomeTable({ ...DEFAULT_PARAMS, mode }).map((row) => row.outcome)).toEqual(
      GOLDEN[mode],
    );
  });

  it("without a record, the redelivered m-2 is added again", () => {
    const trace = run("none");
    expect(kinds(trace)).toEqual([
      "400 receive@0",
      "800 apply@0",
      "1200 ack@0",
      "1600 receive@1",
      "2000 apply@1",
      "2000 crash",
      "3200 restart",
      "3600 receive@1", // read again from committed offset 1
      "4000 apply@1",
      "4400 ack@1",
      "4800 receive@2",
      "5200 apply@2",
      "5600 ack@2",
    ]);
    expect(trace.final).toMatchObject({ balanceCents: 230, deliveries: 4, applied: [1, 2, 1] });
  });

  it("with processed_messages, the copy is skipped", () => {
    const trace = run("dedup-table");
    expect(kinds(trace).slice(7, 10)).toEqual([
      "3600 receive@1",
      "4000 skip-duplicate@1",
      "4400 ack@1",
    ]);
    expect(trace.final).toMatchObject({
      balanceCents: EXPECTED_BALANCE,
      processed: ["m-1", "m-2", "m-3"],
      deliveries: 4,
    });
  });

  it("recording the id in a second transaction leaves a gap", () => {
    expect(run("dedup-after-commit", { crashAfter: "apply" }).final.balanceCents).toBe(230);
    expect(run("dedup-after-commit", { crashAfter: "record" }).final.balanceCents).toBe(
      EXPECTED_BALANCE,
    );
  });

  it("a conditional update skips the stale copy without a record", () => {
    const trace = run("conditional-update");
    expect(trace.events.filter((e) => e.kind === "skip-stale").map((e) => e.offset)).toEqual([1]);
    expect(trace.final).toMatchObject({
      balanceCents: EXPECTED_BALANCE,
      version: 3,
      processed: [],
    });
  });

  it("an id purged before the redelivery arrives no longer protects it", () => {
    // m-2 is recorded at 2000 ms; its copy is checked at 4000 ms.
    expect(run("dedup-table", { retentionMs: 2000 }).final.balanceCents).toBe(230);
    expect(run("dedup-table", { retentionMs: 2400 }).final.balanceCents).toBe(EXPECTED_BALANCE);
    const purged = run("dedup-table", { retentionMs: 1000 });
    expect(purged.events.filter((e) => e.kind === "purge").map((e) => e.at)).toEqual([
      1800, 3000, 5000,
    ]);
  });

  it("a longer outage delays the redelivery, not the outcome", () => {
    const trace = run("dedup-table", { redeliveryMs: 3000 });
    expect(trace.events.find((e) => e.kind === "restart")?.at).toBe(5000);
    expect(trace.outcome).toBe("applied-once");
  });

  it("shows when the consumer is down", () => {
    const trace = run("dedup-table");
    expect(stateAt(trace, 2500).state.down).toBe(true);
    expect(stateAt(trace, 3200).state.down).toBe(false);
    expect(stateAt(trace, 0).index).toBe(-1);
  });

  it("replays the thumbnail runs: 230 without a record, 180 with one", () => {
    const [plain, dedup] = THUMBNAIL_SCENARIO.runs.map(runScenario);
    expect(plain?.final.balanceCents).toBe(230);
    expect(dedup?.final.balanceCents).toBe(EXPECTED_BALANCE);
    for (const trace of [plain, dedup]) {
      expect(trace?.endsAt).toBeLessThanOrEqual(THUMBNAIL_SCENARIO.stillAtMs);
    }
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeLessThan(THUMBNAIL_SCENARIO.periodMs);
  });
});

/* ---------- Cross-check: the TypeScript example on fakes gives the same balances ---------- */

const EXAMPLE_MESSAGES: Message[] = MESSAGES.map((m) => ({ ...m, accountId: "a-1" }));

async function runExample(mode: Mode, crashAfter: CrashPoint, crashOnMessage: number) {
  const db = new FakeConsumerDb();
  const partition = new FakePartition(EXAMPLE_MESSAGES);
  const crashId = EXAMPLE_MESSAGES[crashOnMessage - 1]?.id;
  let pending: CrashPoint = crashAfter;
  let current: string | undefined;
  const crashIf = (step: CrashPoint) => {
    if (pending === step && current === crashId) {
      pending = "none";
      throw new Crash(step);
    }
  };
  // The model's "apply" step ends with its COMMIT.
  db.afterCommit = () => crashIf("apply");
  const handle = async (message: Message) => {
    current = message.id;
    if (mode === "dedup-table") return processOnce(db, "points", message, creditPoints);
    if (mode === "conditional-update") return applySnapshot(db, message);
    if (mode === "dedup-after-commit") {
      // The mistake in example form: check, commit the effect, then record the id.
      if (db.processed.has(`points\u0000${message.id}`)) return "duplicate" as const;
      await db.transaction((tx) => creditPoints(tx, message));
      db.afterCommit = () => crashIf("record");
      await db.transaction(async (tx) => void (await tx.markProcessed("points", message.id)));
      db.afterCommit = () => crashIf("apply");
      return "applied" as const;
    }
    await db.transaction((tx) => creditPoints(tx, message));
    return "applied" as const;
  };
  const source = {
    next: async () => {
      const delivery = await partition.next();
      if (!delivery) return undefined;
      return {
        ...delivery,
        ack: async () => {
          await delivery.ack();
          crashIf("ack");
        },
      };
    },
  };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await consume(source, handle);
      break;
    } catch (error) {
      if (!(error instanceof Crash)) throw error;
      db.afterCommit = () => crashIf("apply");
      partition.restart();
    }
  }
  return { balance: db.balance("a-1"), deliveries: partition.deliveries };
}

describe("the model agrees with the TypeScript example", () => {
  const cases = MODES.flatMap((mode) =>
    crashPointsFor(mode).flatMap((crashAfter) =>
      [1, 2, 3].map((crashOnMessage) => [mode, crashAfter, crashOnMessage] as const),
    ),
  );

  it.each(cases)("%s, crash after %s on message %d", async (mode, crashAfter, crashOnMessage) => {
    const model = runScenario({ ...DEFAULT_PARAMS, mode, crashAfter, crashOnMessage });
    const example = await runExample(mode, crashAfter, crashOnMessage);
    expect(example).toEqual({
      balance: model.final.balanceCents,
      deliveries: model.final.deliveries,
    });
  });
});
