import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/read-replica/recordedRuns";
import {
  CAPACITY,
  failoverRunOf,
  failoverStateAt,
  FAILOVER_STEP_MS,
  LOAD_MODEL,
  loadAt,
  lostOf,
  overloadAt,
  routeRunOf,
  routeStateAt,
  routeWindow,
} from "@/entities/pattern/catalog/read-replica/simulation";

describe("read replica recorded route", () => {
  const run = routeRunOf(RECORDED);

  it("alternates r1 and r2 under a 5 s limit, and r2's reads are behind", () => {
    const lenient = run.reads.filter((read) => read.phase === "lenient");
    expect(lenient.map((read) => read.node)).toEqual(
      Array.from({ length: lenient.length }, (_, index) => (index % 2 === 0 ? "r1" : "r2")),
    );
    for (const read of lenient) expect(read.behind > 0).toBe(read.node === "r2");
  });

  it("skips r2 under a 1 s limit and falls back to the primary with r1 stopped", () => {
    const strict = run.reads.filter((read) => read.phase === "strict");
    expect(new Set(strict.map((read) => read.node))).toEqual(new Set(["r1"]));
    const down = run.reads.filter((read) => read.phase === "r1-down");
    expect(new Set(down.map((read) => read.node))).toEqual(new Set(["primary"]));
    for (const refresh of run.refreshes) expect(refresh.lags.r2).toBeGreaterThan(1_000);
    expect(
      run.refreshes
        .filter((item) => item.phase === "r1-down")
        .every((item) => item.lags.r1 === undefined),
    ).toBe(true);
  });

  it("shows the reads started so far and r1 stopping", () => {
    expect(routeStateAt(run, 0).started.length).toBeLessThanOrEqual(1);
    expect(routeStateAt(run, run.stoppedAt + 1).r1Down).toBe(true);
    const window = routeWindow(run, "max-lag");
    expect(window.from).toBeLessThan(run.stoppedAt);
    expect(window.to).toBeGreaterThan(run.stoppedAt);
  });
});

describe("read replica recorded failover", () => {
  const run = failoverRunOf(RECORDED);

  it("keeps every commit on the delayed replica and loses the unreceived ones on r1", () => {
    expect(run.onPrimary - run.before).toBe(100);
    expect(run.beforePromote.r2).toBeLessThan(run.onPrimary);
    expect(lostOf(run, "r2")).toBe(0);
    expect(lostOf(run, "r1")).toBe(100);
    expect(run.writeUrlReached).toBe("r2 read-write");
  });

  it("steps through detach, commit, kill and the two promotions", () => {
    expect(failoverStateAt(run, 0).r1Receiving).toBe(true);
    const killed = failoverStateAt(run, FAILOVER_STEP_MS * 3);
    expect(killed.primaryAlive).toBe(false);
    expect(killed.counts.primary).toBeNull();
    const end = failoverStateAt(run, FAILOVER_STEP_MS * 10);
    expect(end.promoted).toEqual(["r2", "r1"]);
    expect(end.counts).toEqual({ primary: null, r1: run.promoted.r1, r2: run.promoted.r2 });
  });
});

describe("read replica load model", () => {
  it("overloads a lone primary once reads pass 80 a second", () => {
    const share = overloadAt(LOAD_MODEL.single)!;
    const [primary] = loadAt(LOAD_MODEL.single, share);
    expect(primary!.reads).toBeGreaterThan(80);
    expect(loadAt(LOAD_MODEL.single, share - 0.01)[0]!.reads).toBeLessThanOrEqual(80);
  });

  it("overloads the replicas, not the primary, once writes pass 40 a second", () => {
    const share = overloadAt(LOAD_MODEL.cost)!;
    const loads = loadAt(LOAD_MODEL.cost, share);
    expect(loads[0]!.writes).toBeGreaterThan(40);
    expect(loads[0]!.utilization).toBeLessThan(1);
    expect(loads[1]!.utilization).toBeGreaterThan(1);
    expect(loads[1]!.reads + loads[2]!.reads).toBe(120);
    expect(loadAt(LOAD_MODEL.cost, 1)[0]!.utilization).toBe(70 / CAPACITY);
  });
});
