import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  eventsAt,
  inFlight,
  maxAhead,
  run,
  type Params,
} from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";

const stamps = (params: Params) =>
  Object.fromEntries(
    run(params).events.map((event) => [
      event.id,
      event.stamp ? `${event.stamp.l},${event.stamp.c}` : "refused",
    ]),
  );

describe("hybrid logical clock simulation", () => {
  it("stamps the message scenario with physical clocks, receive before send", () => {
    const params: Params = { ...DEFAULT_PARAMS, mode: "physical" };
    expect(stamps(params)).toEqual({
      a1: "100,0",
      m1: "120,0",
      c1: "130,0",
      "m1@B": "110,0",
      b2: "135,0",
      m2: "160,0",
      "m2@C": "225,0",
    });
    expect(
      run(params)
        .events.filter((event) => event.violation)
        .map((event) => event.id),
    ).toEqual(["m1@B"]);
  });

  it("stamps it with Lamport counters: causal, unrelated to time", () => {
    const params: Params = { ...DEFAULT_PARAMS, mode: "lamport" };
    expect(stamps(params)).toEqual({
      a1: "1,0",
      m1: "2,0",
      c1: "1,0",
      "m1@B": "3,0",
      b2: "4,0",
      m2: "5,0",
      "m2@C": "6,0",
    });
    expect(run(params).events.some((event) => event.violation)).toBe(false);
  });

  it("stamps it with HLC: causal, and l stays near each node's clock", () => {
    expect(stamps(DEFAULT_PARAMS)).toEqual({
      a1: "100,0",
      m1: "120,0",
      c1: "130,0",
      "m1@B": "120,1",
      b2: "135,0",
      m2: "160,0",
      "m2@C": "225,0",
    });
    const trace = run(DEFAULT_PARAMS);
    expect(trace.events.some((event) => event.violation)).toBe(false);
    expect(maxAhead(trace)).toBe(10);
  });

  it("lets a fast clock drag l along without a check", () => {
    const params: Params = { ...DEFAULT_PARAMS, scenario: "fastClock" };
    expect(stamps(params)).toEqual({
      a1: "100,0",
      m3: "420,0",
      "m3@A": "420,1",
      b1: "170,0",
      a2: "420,2",
    });
    expect(maxAhead(run(params))).toBe(270);
  });

  it("refuses the fast clock's message with maxOffset 250", () => {
    const params: Params = { ...DEFAULT_PARAMS, scenario: "fastClock", maxOffset: 250 };
    expect(stamps(params)).toEqual({
      a1: "100,0",
      m3: "420,0",
      "m3@A": "refused",
      b1: "170,0",
      a2: "200,0",
    });
    expect(run(params).events.find((event) => event.refused)?.pt).toBe(150);
  });

  it("replays the thumbnail moments", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(inFlight(trace, 135)).toEqual([expect.objectContaining({ id: "m1", t: 0.5 })]);
    expect(eventsAt(trace, 190).map((event) => event.id)).toEqual(["a1", "m1", "c1", "m1@B", "b2"]);
  });
});
