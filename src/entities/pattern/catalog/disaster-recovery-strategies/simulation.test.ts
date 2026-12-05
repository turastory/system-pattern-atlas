import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/disaster-recovery-strategies/recordedRuns";
import {
  caseOf,
  eventAt,
  failedAfterLoss,
  firstOkAfterLoss,
  lostWrites,
  medianMs,
  outcomeOf,
  phaseAt,
  READER_B,
  runsItsRunbook,
  SCENE_IDS,
  stepSpans,
  STRATEGIES,
  WRITER_B,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/simulation";

describe("disaster-recovery-strategies recorded runs", () => {
  it("runs the steps of recoveryRunbook.ts for each strategy", () => {
    for (const id of STRATEGIES) expect(runsItsRunbook(caseOf(RECORDED, id), id), id).toBe(true);
  });

  it("keeps every lost write inside the recorded window", () => {
    for (const id of STRATEGIES) {
      const rc = caseOf(RECORDED, id);
      expect(lostWrites(rc), id).toBe(rc.summary.lostWrites);
    }
  });

  it("detects the loss of region-a about 1 s in and serves writes again within 2 s", () => {
    for (const id of STRATEGIES) {
      const rc = caseOf(RECORDED, id);
      expect(eventAt(rc, "detected")).toBeGreaterThan(900);
      expect(firstOkAfterLoss(rc, 0)).toBeLessThan(2_000);
      expect(Math.abs((firstOkAfterLoss(rc, 0) ?? 0) - rc.summary.rtoMs)).toBeLessThanOrEqual(1);
    }
  });

  it("names the phase in progress", () => {
    const rc = caseOf(RECORDED, "pilot-light");
    const [promote, start] = stepSpans(rc);
    expect(phaseAt(rc, -1)).toBeNull();
    expect(phaseAt(rc, 500)).toBe("detect");
    expect(phaseAt(rc, (promote?.from ?? 0) + 1)).toBe("promote-data");
    expect(phaseAt(rc, (start?.from ?? 0) + 1)).toBe("start-app");
    expect(phaseAt(rc, 5_000)).toBe("done");
  });

  it("keeps region-b's reads going in active/active and pays a round trip on its writes", () => {
    const rc = caseOf(RECORDED, "active-active");
    expect(failedAfterLoss(rc, READER_B)).toBe(0);
    expect(medianMs(rc, WRITER_B, -5_000, 0)).toBeGreaterThan(80);
    expect(medianMs(rc, 1, -5_000, 0)).toBeLessThan(20);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "restored-with-loss",
      "switched-on",
      "promoted",
      "reads-kept",
      "steps-compared",
    ]);
  });
});
