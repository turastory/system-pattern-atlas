import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/static-stability/recordedRuns";
import {
  after,
  backToFullAt,
  caseOf,
  newPods,
  outcomeOf,
  readyPerZone,
  rejectedShare,
  scaleResult,
  SCENE_IDS,
  zoneOutOfServiceAt,
  zoneRow,
} from "@/entities/pattern/catalog/static-stability/simulation";

describe("static stability recorded runs", () => {
  it("runs 60 requests a second against pods that take 12 each", () => {
    for (const rc of RECORDED.cases) {
      expect(rc.load).toBe(60);
      expect(rc.rpsPerPod).toBe(12);
      expect(after(rc).length).toBeGreaterThan(3_000);
    }
  });

  it("starts with 2 or 3 ready pods per zone", () => {
    expect(readyPerZone(caseOf(RECORDED, "reactive"), -1)).toEqual([2, 2, 2]);
    expect(readyPerZone(caseOf(RECORDED, "preprov"), -1)).toEqual([3, 3, 3]);
  });

  it("rejects far more while replacements are missing than after they are ready", () => {
    const rc = caseOf(RECORDED, "reactive");
    const out = zoneOutOfServiceAt(rc) ?? 0;
    const full = backToFullAt(rc) ?? 0;
    expect(full - out).toBeGreaterThan(5_000);
    expect(rejectedShare(rc, out, full)).toBeGreaterThan(0.12);
    expect(rejectedShare(rc, full + 2_000, Infinity)).toBeLessThan(0.04);
    expect(newPods(rc)).toHaveLength(2);
  });

  it("absorbs the zone loss with 9 pods and makes none", () => {
    const rc = caseOf(RECORDED, "preprov");
    expect(rejectedShare(rc, zoneOutOfServiceAt(rc) ?? 0, Infinity)).toBeLessThan(0.04);
    expect(newPods(rc)).toHaveLength(0);
  });

  it("keeps serving with the control plane killed while scaling fails", () => {
    const rc = caseOf(RECORDED, "cp-down");
    expect(scaleResult(rc)).toBe("failed");
    expect(after(rc).filter((request) => request[2] === 0)).toHaveLength(0);
    expect(newPods(rc)).toHaveLength(0);
  });

  it("needs 1 / (N - 1) extra for N zones", () => {
    expect([2, 3, 4, 6].map((zones) => Math.round(zoneRow(zones).extra * 100))).toEqual([
      100, 50, 33, 20,
    ]);
    expect(zoneRow(3).usedWhenAllUp).toBeCloseTo(2 / 3);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "short-until-replaced",
      "data-plane-serves",
      "absorbed",
      "fewer-extra",
    ]);
  });
});
