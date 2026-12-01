import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  runScenario,
  stateAt,
  STEP_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import {
  flightsAt,
  groupBlocked,
  nextWait,
  queueCells,
  RECEIVE_SLOTS,
  receivesOf,
  redrivenBodies,
} from "@/entities/pattern/catalog/dead-letter-queue/stage";

const run = (change: Partial<SimulationParams>) => runScenario({ ...DEFAULT_PARAMS, ...change });

describe("dead-letter queue stage helpers", () => {
  it("labels each receive, telling a blocked group from an empty queue", () => {
    const receives = receivesOf(run({}));
    expect(receives.length).toBeLessThanOrEqual(RECEIVE_SLOTS);
    expect(receives.map((result) => result.kind[0]).join("")).toBe("ppfbbfbbfbbppp" + "eee" + "p");
    expect(receives.filter((result) => result.moved).map((result) => result.at)).toEqual([
      12 * STEP_MS,
    ]);
  });

  it("colours the failed head red and the messages behind it amber", () => {
    const { state } = stateAt(run({ redrivePolicy: false }), 4 * STEP_MS);
    expect(groupBlocked(state)).toBe(true);
    expect(queueCells(state).map((cell) => [cell.text, cell.tone, cell.dashed])).toEqual([
      ["m-3", "fail", true],
      ["m-4", "block", false],
      ["m-5", "block", false],
      ["m-6", "block", false],
    ]);
  });

  it("moves the receive packet in the first half of a step and the delete in the second", () => {
    const trace = run({});
    const at = STEP_MS;
    expect(flightsAt(trace, at - STEP_MS * 0.75).map((flight) => flight.hop)).toEqual(["receive"]);
    expect(flightsAt(trace, at - STEP_MS * 0.25).map((flight) => flight.hop)).toEqual(["delete"]);
    const failed = flightsAt(trace, 3 * STEP_MS - STEP_MS * 0.6);
    expect(failed).toMatchObject([{ hop: "receive", tone: "fail", failed: true }]);
  });

  it("marks only redriven messages, and stops the m-4 clock when it is processed", () => {
    expect([...redrivenBodies(run({}))]).toEqual(["m-3"]);
    expect(redrivenBodies(run({ moveTask: false })).size).toBe(0);
    const trace = run({});
    expect(nextWait(trace, 5 * STEP_MS)).toEqual({ ms: 5 * STEP_MS, done: false });
    expect(nextWait(trace, 20 * STEP_MS)).toEqual({ ms: 12 * STEP_MS, done: true });
  });
});
