import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  eventById,
  happenedBefore,
  run,
  stateAt,
  THUMBNAIL_PARAMS,
  THUMBNAIL_SCENARIO,
  totalOrder,
  violations,
} from "@/entities/pattern/catalog/lamport-clock/simulation";

const stamps = (trace: ReturnType<typeof run>) =>
  Object.fromEntries(trace.events.map((event) => [event.id, event.stamp]));

describe("Lamport clock model", () => {
  it("stamps the message run with Lamport counters", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(stamps(trace)).toEqual({ a: 1, x: 1, e: 1, b: 2, f: 2, c: 3, g: 3, d: 4, h: 5 });
    expect(eventById(trace, "c").before).toBe(1);
    expect(eventById(trace, "h").before).toBe(3);
    expect(violations(trace)).toEqual([]);
  });

  it("receives m1 before it was sent by the physical clocks", () => {
    const trace = run({ ...DEFAULT_PARAMS, clock: "physical" });
    expect(eventById(trace, "b").stamp).toBe(2_900);
    expect(eventById(trace, "c").stamp).toBe(2_600);
    expect(violations(trace).map((message) => message.id)).toEqual(["m1"]);
  });

  it("follows happened-before through messages only", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(happenedBefore(trace, "a", "h")).toBe(true);
    expect(happenedBefore(trace, "x", "d")).toBe(true);
    expect(happenedBefore(trace, "a", "g")).toBe(false);
    expect(happenedBefore(trace, "g", "a")).toBe(false);
    // Concurrent, yet the counters look ordered.
    expect(eventById(trace, "a").stamp).toBeLessThan(eventById(trace, "g").stamp!);
  });

  it("orders every event by counter, then process", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(totalOrder(trace).map((event) => event.id)).toEqual([
      "a",
      "x",
      "e",
      "b",
      "f",
      "c",
      "g",
      "d",
      "h",
    ]);
  });

  it("puts request B before request A after the phone call", () => {
    const trace = run({ ...DEFAULT_PARAMS, scenario: "phone" });
    expect(stamps(trace)).toEqual({ a: 1, b: 2, A: 3, B: 1 });
    expect(trace.phone).toEqual(["A", "B"]);
    expect(happenedBefore(trace, "A", "B")).toBe(false);
    const order = totalOrder(trace).map((event) => event.id);
    expect(order.indexOf("B")).toBeLessThan(order.indexOf("A"));
  });

  it("keeps m1 on the wire between its send and receive", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(stateAt(trace, 899).inFlight).toEqual([]);
    expect(stateAt(trace, 1_350).inFlight.map((message) => [message.id, message.t])).toEqual([
      ["m1", 0.5],
    ]);
    expect(stateAt(trace, 1_800).last?.id).toBe("c");
  });

  it("loops the thumbnail over the whole message run", () => {
    const trace = run(THUMBNAIL_PARAMS);
    expect(stateAt(trace, THUMBNAIL_SCENARIO.stillAtMs).done).toHaveLength(9);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_200);
  });
});
