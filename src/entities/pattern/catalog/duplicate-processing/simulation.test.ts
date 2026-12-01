import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CRASH_SLACK_MS,
  DEFAULT_PARAMS,
  ORDERS,
  REASSIGN_MS,
  runScenario,
  SESSION_TIMEOUT_MS,
  stateAt,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/duplicate-processing/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/duplicate-processing/verifiedRuns";

const run = (change: Partial<SimulationParams>) => runScenario({ ...DEFAULT_PARAMS, ...change });
const RESULTS = resolve(process.cwd(), "../research/verify/duplicate-processing/results.tsv");

/** results.tsv read on its own, so the summary in verifiedRuns.ts can't drift from the run. */
function summarize(scenario: string) {
  const rows = readFileSync(RESULTS, "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.split("\t"))
    .filter((cells) => cells[0] === scenario)
    .map(([, consumer, event, order, , epochMs]) => ({
      consumer,
      event,
      order,
      at: Number(epochMs),
    }));
  const first = rows[0]?.at ?? 0;
  const count = (event: string) => rows.filter((row) => row.event === event).length;
  const crash = rows.find((row) => row.event === "crash");
  const takeover = crash && rows.find((row) => row.event === "assigned" && row.at > crash.at);
  return {
    ranForMs: (rows.at(-1)?.at ?? 0) - first,
    chargesPerOrder: ORDERS.map(
      (order) => rows.filter((row) => row.event === "charge" && row.order === order).length,
    ),
    commits: count("commit"),
    commitFailures: count("commit-failed"),
    reassignments: count("assigned") - 1,
    ...(crash && takeover ? { crashToTakeoverMs: takeover.at - crash.at } : {}),
  };
}

describe("verifiedRuns.ts", () => {
  it.each(VERIFIED.scenarios.map((s) => [s.scenario, s] as const))(
    "matches results.tsv for %s",
    (scenario, recorded) => {
      expect(summarize(scenario)).toEqual({
        ranForMs: recorded.ranForMs,
        chargesPerOrder: recorded.chargesPerOrder,
        commits: recorded.commits,
        commitFailures: recorded.commitFailures,
        reassignments: recorded.reassignments,
        ...("crashToTakeoverMs" in recorded
          ? { crashToTakeoverMs: recorded.crashToTakeoverMs }
          : {}),
      });
    },
  );
});

describe("duplicate processing simulation", () => {
  it("never commits when a batch outlasts max.poll.interval.ms, and charges the batch again and again", () => {
    const trace = run({});
    expect(trace.budgetFits).toBe(false);
    expect(trace.drained).toBe(false);
    expect(trace.final.timesCharged).toEqual([8, 7, 7, 0, 0, 0]);
    expect(trace.final.counters).toMatchObject({
      commits: 0,
      commitFailures: 7,
      reassignments: 7,
      duplicateCharges: 19,
    });
  });

  it("agrees with the Kafka 4.1.1 run on what the poll timeout does", () => {
    const recorded = VERIFIED.scenarios[0];
    const trace = run({
      maxPollRecords: recorded.config.maxPollRecords,
      maxPollIntervalMs: recorded.config.maxPollIntervalMs,
      chargeMs: recorded.config.chargeMs,
    });
    // Same shape: the first batch charged over and over, nothing after it, no commit.
    expect(recorded.chargesPerOrder.slice(3)).toEqual([0, 0, 0]);
    expect(trace.final.timesCharged.slice(3)).toEqual([0, 0, 0]);
    expect(recorded.commits).toBe(0);
    expect(trace.final.counters.commits).toBe(0);
    // The model hands over REASSIGN_MS after the deadline; the run took 29 to 64 ms (once 464 ms),
    // so the model fits one more round into the same time.
    const rounds = trace.final.timesCharged[0]!;
    expect(rounds - recorded.chargesPerOrder[0]!).toBeLessThanOrEqual(1);
  });

  it("lets the member that left finish its batch while the new owner reads the same records", () => {
    const trace = run({});
    const left = trace.events.find((event) => event.kind === "left-group");
    const assigned = trace.events.find((event) => event.kind === "assigned");
    const lateCharge = trace.events.find(
      (event) => event.kind === "charged" && event.consumer === "c1" && event.order === "o-3",
    );
    expect(left).toMatchObject({ at: DEFAULT_PARAMS.maxPollIntervalMs, consumer: "c1" });
    expect(assigned).toMatchObject({
      at: left!.at + REASSIGN_MS,
      consumer: "c2",
      detail: "from offset 0",
    });
    expect(lateCharge!.at).toBeGreaterThan(assigned!.at);
    expect(
      trace.events.find((event) => event.kind === "commit-failed" && event.consumer === "c1"),
    ).toMatchObject({ at: lateCharge!.at, detail: "CommitFailedException" });
  });

  it("charges each order once when the batch fits, like the run with max.poll.records 2", () => {
    const trace = run({ maxPollRecords: 2 });
    expect(trace.budgetFits).toBe(true);
    expect(trace.drained).toBe(true);
    expect(trace.final.timesCharged).toEqual(VERIFIED.scenarios[1].chargesPerOrder);
    expect(trace.final.counters.commits).toBe(VERIFIED.scenarios[1].commits);
  });

  it("also fits by raising max.poll.interval.ms instead", () => {
    expect(run({ maxPollIntervalMs: 3_500 }).final.timesCharged).toEqual([1, 1, 1, 1, 1, 1]);
    expect(run({ maxPollIntervalMs: 3_000 }).drained).toBe(false);
  });

  it("charges the uncommitted orders again after a crash, once session.timeout.ms passes", () => {
    const recorded = VERIFIED.scenarios[2];
    const trace = run({
      crash: true,
      maxPollIntervalMs: recorded.config.maxPollIntervalMs,
      chargeMs: recorded.config.chargeMs,
    });
    const crash = trace.events.find((event) => event.kind === "crash")!;
    const takeover = trace.events.find((event) => event.kind === "assigned")!;
    expect(takeover.at - crash.at).toBe(SESSION_TIMEOUT_MS + CRASH_SLACK_MS);
    expect(Math.abs(takeover.at - crash.at - (recorded.crashToTakeoverMs ?? 0))).toBeLessThan(50);
    expect(trace.final.timesCharged.slice(0, 3)).toEqual(recorded.chargesPerOrder.slice(0, 3));
    expect(trace.final.counters.duplicateCharges).toBe(2);
  });

  it("moves money once per order with an idempotency key, but still makes no progress", () => {
    const trace = run({ idempotencyKey: true });
    expect(trace.final.timesCharged).toEqual([1, 1, 1, 0, 0, 0]);
    expect(trace.final.counters.duplicateCharges).toBe(0);
    expect(trace.final.counters.replayed).toBe(19);
    expect(trace.drained).toBe(false);
  });

  it("drops the double charge from a crash with an idempotency key", () => {
    const trace = run({
      crash: true,
      idempotencyKey: true,
      maxPollIntervalMs: 300_000,
      chargeMs: 2_000,
    });
    expect(trace.final.counters).toMatchObject({ duplicateCharges: 0, replayed: 2 });
  });

  it("exposes per-tick state for the stage", () => {
    const trace = run({});
    const { state } = stateAt(trace, 2_600);
    expect(state.consumers.map((consumer) => consumer.role)).toEqual(["left", "owner"]);
    expect(state.consumers[0]).toMatchObject({ charging: "o-3", pollDeadline: 2_500 });
    expect(state.consumers[1]).toMatchObject({ batch: ["o-1", "o-2", "o-3"], pollDeadline: 5_030 });
    expect(state.committedOffset).toBe(0);
    expect(stateAt(trace, -1).index).toBe(-1);
  });

  it("is deterministic", () => {
    expect(run({})).toEqual(run({}));
  });

  it("pins the thumbnail scenario", () => {
    const [overrun, fits] = THUMBNAIL_SCENARIO.lanes.map(runScenario);
    expect(stateAt(overrun!, THUMBNAIL_SCENARIO.periodMs).state.timesCharged.slice(0, 1)).toEqual([
      4,
    ]);
    expect(stateAt(overrun!, THUMBNAIL_SCENARIO.stillAtMs).state.timesCharged).toEqual([
      3, 2, 2, 0, 0, 0,
    ]);
    expect(stateAt(fits!, THUMBNAIL_SCENARIO.stillAtMs).state.timesCharged).toEqual([
      1, 1, 1, 1, 1, 1,
    ]);
  });
});
