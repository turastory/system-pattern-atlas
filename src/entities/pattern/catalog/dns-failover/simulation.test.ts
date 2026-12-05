import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dns-failover/recordedRuns";
import {
  A,
  after,
  B,
  caseOf,
  failedAfter,
  firstToB,
  lastFailedAt,
  modelMoveAt,
  modelSwitchAt,
  outcomeOf,
  SCENE_IDS,
} from "@/entities/pattern/catalog/dns-failover/simulation";

describe("dns failover recorded runs", () => {
  it("sends 10 requests a second through the whole run", () => {
    for (const rc of RECORDED.cases) {
      const span = (rc.requests.at(-1)?.[0] ?? 0) - (rc.requests[0]?.[0] ?? 0);
      expect(rc.requests.length).toBeGreaterThan((span / 100) * 0.95);
    }
  });

  it("switches the name after three failed checks, as the snippet's check does", () => {
    for (const id of ["ttl-5", "ttl-30", "pinned"] as const) {
      const rc = caseOf(RECORDED, id);
      expect(rc.probes).toHaveLength(3);
      const model = modelSwitchAt(rc) ?? 0;
      expect((rc.switchAt ?? 0) - model).toBeGreaterThanOrEqual(0);
      expect((rc.switchAt ?? 0) - model).toBeLessThan(100);
      expect(rc.switchAt).toBeGreaterThan(2_500);
      expect(rc.switchAt).toBeLessThan(3_500);
    }
    expect(caseOf(RECORDED, "none").switchAt).toBeNull();
  });

  it("moves the client when the cached answer expires, within a second of the model", () => {
    for (const id of ["ttl-5", "ttl-30"] as const) {
      const rc = caseOf(RECORDED, id);
      const moved = firstToB(rc) ?? 0;
      const model = modelMoveAt(rc) ?? 0;
      expect(moved).toBeGreaterThan(rc.switchAt ?? 0);
      expect(Math.abs(moved - model)).toBeLessThan(1_000);
      expect(lastFailedAt(rc)).toBeLessThan(moved);
    }
  });

  it("never moves a client that resolved once, while the resolver already answers b", () => {
    const rc = caseOf(RECORDED, "pinned");
    expect(after(rc).every((request) => request[1] === A)).toBe(true);
    expect(failedAfter(rc)).toHaveLength(after(rc).length);
    expect(rc.ttls.some((row) => row[0] > 0 && row[1] === B)).toBe(true);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "all-fail",
      "moved-after-ttl",
      "ttl-bound",
      "never-moved",
    ]);
  });
});
