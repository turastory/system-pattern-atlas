import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/virtual-ip-failover/recordedRuns";
import {
  after,
  caseOf,
  failedAfter,
  firstAnsweredBy,
  holdsVip,
  LB1,
  LB2,
  modelTakeoverWindow,
  outcomeOf,
  SCENE_IDS,
  stateAt,
  stateChangeAt,
  twoMacProbes,
} from "@/entities/pattern/catalog/virtual-ip-failover/simulation";

describe("virtual ip failover recorded runs", () => {
  it("sends a request every 50 ms after every fault", () => {
    for (const rc of RECORDED.cases)
      expect(after(rc).length).toBeGreaterThan(rc.case === "split" ? 300 : 150);
  });

  it("starts every case with lb1 holding the virtual IP", () => {
    for (const rc of RECORDED.cases) {
      expect(holdsVip(rc, LB1, -1)).toBe(true);
      expect(holdsVip(rc, LB2, -1)).toBe(false);
      expect(stateAt(rc, LB1, -1)).toBe("MASTER");
    }
  });

  it("hands the IP to lb2 inside the window of RFC 9568's timers", () => {
    for (const id of ["down-1", "down-0.1"] as const) {
      const rc = caseOf(RECORDED, id);
      const window = modelTakeoverWindow(rc);
      const at = firstAnsweredBy(rc, LB2) ?? 0;
      expect(at).toBeGreaterThanOrEqual(window.from);
      expect(at).toBeLessThanOrEqual(window.to);
    }
  });

  it("keeps the IP on lb1 while its web server is dead unless the script is tracked", () => {
    const untracked = caseOf(RECORDED, "web-untracked");
    expect(firstAnsweredBy(untracked, LB2)).toBeNull();
    expect(holdsVip(untracked, LB1, 7_000)).toBe(true);
    const tracked = caseOf(RECORDED, "web-tracked");
    expect(stateChangeAt(tracked, LB1, "FAULT")).toBeLessThan(2_500);
    expect(firstAnsweredBy(tracked, LB2)).toBeLessThan(2_500);
    expect(failedAfter(tracked).length).toBeLessThan(failedAfter(untracked).length);
  });

  it("makes both nodes MASTER while VRRP is blocked, and lb2 BACKUP again after", () => {
    const rc = caseOf(RECORDED, "split");
    const master = stateChangeAt(rc, LB2, "MASTER") ?? 0;
    expect(holdsVip(rc, LB1, master + 500) && holdsVip(rc, LB2, master + 500)).toBe(true);
    expect(twoMacProbes(rc).every((row) => row[0] > master && row[0] < (rc.heal ?? 0))).toBe(true);
    expect(stateChangeAt(rc, LB2, "BACKUP")).toBeGreaterThan(rc.heal ?? Infinity);
    expect(failedAfter(rc)).toHaveLength(0);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "taken-over",
      "faster",
      "tracked",
      "two-masters",
    ]);
  });
});
