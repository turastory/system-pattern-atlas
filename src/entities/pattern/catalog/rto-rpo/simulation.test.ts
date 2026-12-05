import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/rto-rpo/recordedRuns";
import {
  CASE_IDS,
  caseOf,
  eventAt,
  lastBackup,
  medianCommitMs,
  modelMeasure,
  outcomeOf,
  SCENE_IDS,
  servingAgainAt,
  stepEndedAt,
  writesBeforeLoss,
} from "@/entities/pattern/catalog/rto-rpo/simulation";

describe("rto-rpo recorded runs", () => {
  it("gives the same RTO, RPO and lost writes through recoveryObjectives.ts as the lab", () => {
    for (const id of CASE_IDS) {
      const rc = caseOf(RECORDED, id);
      const m = modelMeasure(rc);
      expect(m.lostWrites, id).toBe(rc.summary.lostWrites);
      expect(Math.abs(m.rtoMs - rc.summary.rtoMs), id).toBeLessThanOrEqual(1);
      expect(Math.abs(m.rpoMs - rc.summary.rpoMs), id).toBeLessThanOrEqual(1);
    }
  });

  it("keeps every lost write inside the recorded window", () => {
    for (const id of CASE_IDS) {
      const rc = caseOf(RECORDED, id);
      expect(writesBeforeLoss(rc).lost).toBe(rc.summary.lostWrites);
    }
  });

  it("detects the loss after three failed checks, about 1 s in", () => {
    for (const id of CASE_IDS) {
      const detected = eventAt(caseOf(RECORDED, id), "detected") ?? 0;
      expect(detected).toBeGreaterThan(900);
      expect(detected).toBeLessThan(1_300);
    }
  });

  it("restores the backup taken about 7 s before the loss", () => {
    const rc = caseOf(RECORDED, "backup");
    const backup = lastBackup(rc);
    expect(backup?.[0]).toBeLessThan(-6_000);
    expect(servingAgainAt(rc)).toBeGreaterThanOrEqual(stepEndedAt(rc, "restore-data") ?? Infinity);
  });

  it("pays for the synchronous standby with about one round trip per commit", () => {
    expect(medianCommitMs(caseOf(RECORDED, "sync"), -5_000, 0)).toBeGreaterThan(80);
    expect(medianCommitMs(caseOf(RECORDED, "async"), -5_000, 0)).toBeLessThan(10);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "downtime",
      "lost-since-backup",
      "lost-since-archive",
      "lost-in-flight",
      "nothing-lost",
      "ranked",
    ]);
  });
});
