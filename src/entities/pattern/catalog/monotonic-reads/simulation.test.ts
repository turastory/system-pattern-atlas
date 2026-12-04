import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/monotonic-reads/recordedRuns";
import {
  outcomeOf,
  runOf,
  SCENE_CASES,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/monotonic-reads/simulation";

const values = (sceneCase: (typeof SCENE_CASES)[number]) =>
  runOf(RECORDED, sceneCase).reads.map((read) => read.value);

describe("monotonic reads recorded cases", () => {
  it("records PostgreSQL 17 with r2 replaying 1.5 s late", () => {
    expect(RECORDED.image).toMatch(/^postgres:17\./);
    expect(RECORDED.version).toMatch(/^17\./);
    expect(RECORDED.rows.find((row) => row.step === "config")?.value).toBe("1500ms");
  });

  it("writes 1 to 8 and reads 8 times in every case", () => {
    for (const sceneCase of SCENE_CASES) {
      const run = runOf(RECORDED, sceneCase);
      expect(run.writes.map((write) => write.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(run.reads).toHaveLength(8);
    }
  });

  it("reads late but never back on one replica", () => {
    expect(values("one-replica")).toEqual([0, 0, 0, 0, 1, 2, 3, 4]);
    expect(outcomeOf(runOf(RECORDED, "one-replica"))).toBe("monotonic");
  });

  it("goes back on every r2 read when alternating", () => {
    const run = runOf(RECORDED, "round-robin");
    expect(values("round-robin")).toEqual([1, 0, 3, 0, 5, 2, 7, 4]);
    expect(run.reads.filter((read) => read.back).map((read) => read.replica)).toEqual([
      "r2",
      "r2",
      "r2",
      "r2",
    ]);
  });

  it("goes back after the sticky replica dies, and not with the LSN floor", () => {
    const sticky = runOf(RECORDED, "sticky-failover");
    expect(values("sticky-failover")).toEqual([1, 2, 3, 4, 1, 2, 3, 4]);
    expect(sticky.reads.filter((read) => read.back)).toHaveLength(3);
    expect(sticky.killAt).toBeGreaterThan(1_400);
    expect(sticky.reads[4]?.replica).toBe("r2");

    const floor = runOf(RECORDED, "lsn-floor-failover");
    expect(values("lsn-floor-failover")).toEqual([1, 2, 3, 4, 4, 4, 4, 4]);
    expect(outcomeOf(floor)).toBe("monotonic");
    expect(floor.reads[4]).toMatchObject({ replica: "r2", behindChecks: 18 });
    expect(floor.reads[4]!.doneAt - floor.reads[4]!.at).toBeGreaterThan(900);
  });

  it("shows replica values, the dead r1 and the wait at a moment", () => {
    const run = runOf(RECORDED, "lsn-floor-failover");
    const waiting = stateAt(run, 2_200);
    expect(waiting).toMatchObject({ r1Down: true, waiting: true, back: 0 });
    expect(waiting.replicas.r2).toBeLessThan(4);
    expect(stateAt(run, 3_400).replicas.r2).toBe(5);
    expect(stateAt(runOf(RECORDED, "round-robin"), 700).lastRead).toMatchObject({
      value: 0,
      back: true,
    });
  });

  it("loops the alternating and LSN floor cases on the card", () => {
    expect(THUMBNAIL_SCENARIO.lanes).toEqual(["round-robin", "lsn-floor-failover"]);
  });
});
