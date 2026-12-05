import { describe, expect, it } from "vitest";

import {
  eventsAt,
  inFlight,
  run,
  THUMBNAIL_SCENARIO,
  wallClock,
} from "@/entities/pattern/catalog/clock-skew/simulation";

describe("clock skew model", () => {
  it("reads offset, rate and steps", () => {
    const spec = { offset: -50, rate: 1.2, steps: [{ at: 150, by: -30 }] };
    expect(wallClock(spec, 100)).toBe(70);
    expect(wallClock(spec, 150)).toBe(100);
  });

  it("drift: B's next event after the NTP step gets a smaller stamp", () => {
    const trace = run("drift");
    expect(trace.outcome).toEqual({ kind: "backwards", before: 168, after: 162 });
  });

  it("lww: S keeps x=1 and drops B's later x=2 stamped 80", () => {
    const trace = run("lww");
    const writes = trace.events.filter((event) => event.kind === "write");
    expect(writes.map((event) => [event.node, event.at, event.stamp])).toEqual([
      ["A", 100, 100],
      ["B", 130, 80],
    ]);
    const applied = trace.events.filter((event) => event.kind === "apply");
    expect(applied.map((event) => event.kept)).toEqual([true, false]);
    expect(trace.outcome).toEqual({ kind: "lost", kept: "x=1", lost: "x=2" });
  });

  it("leaseWall: A keeps acting until 240 while B holds the lease from 200", () => {
    const trace = run("leaseWall");
    expect(trace.outcome).toEqual({ kind: "twoLeaders", from: 200, to: 240 });
    const conflicts = trace.events.filter((event) => event.kind === "leaseWrite" && event.conflict);
    expect(conflicts.map((event) => [event.node, event.at])).toEqual([
      ["A", 220],
      ["B", 220],
    ]);
  });

  it("leaseMonotonic: A stops at 190, before B's lease starts", () => {
    const trace = run("leaseMonotonic");
    expect(trace.outcome).toEqual({ kind: "disjoint", stoppedAt: 190, nextFrom: 200 });
    expect(trace.events.some((event) => event.kind === "leaseWrite" && event.conflict)).toBe(false);
  });

  it("commitWait: B's later write gets the larger timestamp after a wait of about 2 epsilon", () => {
    const trace = run("commitWait");
    const writes = trace.events.filter((event) => event.kind === "write");
    expect(writes.map((event) => event.stamp)).toEqual([155, 225]);
    expect(trace.outcome).toEqual({ kind: "ordered", kept: "x=2", waits: [111, 111] });
  });

  it("plays messages and events in time order", () => {
    const trace = run("lww");
    expect(eventsAt(trace, 99)).toHaveLength(0);
    expect(inFlight(trace, 105)).toEqual([expect.objectContaining({ from: "A", t: 0.5 })]);
  });

  it("loops the lww run on the thumbnail", () => {
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBe(80 * 30);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(80 * 30 + 2000);
  });
});
