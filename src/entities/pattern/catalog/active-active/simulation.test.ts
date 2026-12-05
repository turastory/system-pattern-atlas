import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/active-active/recordedRuns";
import {
  conflictRunOf,
  lbRunOf,
  lbStateAt,
  medianP50,
  ownerAt,
  utilAfterKill,
  writeDoneAt,
} from "@/entities/pattern/catalog/active-active/simulation";

describe("active-active recorded load balancer runs", () => {
  it("splits 60 requests a second evenly and doubles b1 without errors after b2 stops", () => {
    const run = lbRunOf(RECORDED, 60);
    const before = lbStateAt(run, run.killAt - 1);
    expect(before.util.b1).toBeGreaterThan(0.25);
    expect(before.util.b1).toBeLessThan(0.35);
    expect(run.predicted).toBeCloseTo(0.6, 1);
    expect(utilAfterKill(run)).toBeCloseTo(0.6, 1);
    expect(lbStateAt(run, run.endsAt).errors).toBe(0);
    expect(run.log.refusedB2).toBeGreaterThan(0);
    expect(
      Math.abs(medianP50(run, 0, run.killAt) - medianP50(run, run.killAt, run.endsAt)),
    ).toBeLessThan(3);
  });

  it("at 120 a second loses b1 too once b2 stops", () => {
    const run = lbRunOf(RECORDED, 120);
    expect(run.predicted).toBeGreaterThan(1);
    expect(run.log.timeoutsB1).toBeGreaterThan(0);
    const end = lbStateAt(run, run.endsAt);
    expect(end.b1Out).toBe(true);
    expect(end.errors).toBe(run.log.noLive);
    expect(medianP50(run, run.killAt, run.endsAt)).toBeGreaterThan(
      medianP50(run, 0, run.killAt) * 4,
    );
  });
});

describe("active-active recorded conflicts", () => {
  const run = conflictRunOf(RECORDED);

  it("ends with each side holding the other's owner", () => {
    expect(run.sameKey).toEqual({ a: "b", b: "a" });
    expect(ownerAt(run, "a", "write")).toBe("a");
    expect(ownerAt(run, "a", "settled")).toBe("b");
  });

  it("loses increments written on both sides and none written on a home side", () => {
    expect(run.counter.a).toBe(run.counter.b);
    expect(run.counter.a).toBeLessThan(run.increments * 2);
    expect(run.home.keys).toEqual({ a: "user:2", b: "user:1" });
    for (const side of ["a", "b"] as const)
      expect(Object.values(run.home.counts[side])).toEqual([run.increments, run.increments]);
  });
});

describe("active-active latency model", () => {
  it("adds one round trip to a write confirmed by another region", () => {
    expect(writeDoneAt("async")).toBe(2);
    expect(writeDoneAt("sync")).toBe(72);
  });
});
