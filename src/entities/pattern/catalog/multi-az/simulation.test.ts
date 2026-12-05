import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/multi-az/recordedRuns";
import {
  A,
  after,
  backToFullAt,
  caseOf,
  eventAt,
  failedAfter,
  medianLatency,
  modelReplacementZone,
  outcomeOf,
  pendingAtEnd,
  podsAt,
  READY,
  SCENE_IDS,
  zoneOutOfServiceAt,
} from "@/entities/pattern/catalog/multi-az/simulation";

describe("multi-az recorded runs", () => {
  it("sends 30 requests a second and starts with 6 ready pods", () => {
    for (const rc of RECORDED.cases) {
      expect(after(rc).length).toBeGreaterThan(1_500);
      expect(podsAt(rc, -1).filter((pod) => pod.state === READY)).toHaveLength(6);
      expect(failedAfter(rc, -Infinity).filter((request) => request[0] < 0)).toHaveLength(0);
    }
  });

  it("spreads the pods 2, 2, 2 except in one-zone", () => {
    const perZone = (id: "one-zone" | "spread-dns") =>
      [0, 1, 2].map(
        (zone) => podsAt(caseOf(RECORDED, id), -1).filter((p) => p.zone === zone).length,
      );
    expect(perZone("one-zone")).toEqual([6, 0, 0]);
    expect(perZone("spread-dns")).toEqual([2, 2, 2]);
  });

  it("drops zone-a from the Service within the node grace period", () => {
    for (const id of ["one-zone", "spread-dns", "spread-any"] as const) {
      const out = zoneOutOfServiceAt(caseOf(RECORDED, id)) ?? Infinity;
      expect(out).toBeGreaterThan(10_000);
      expect(out).toBeLessThan(21_000);
    }
  });

  it("fails about a third of the requests while zone-a is still listed", () => {
    const rc = caseOf(RECORDED, "spread-dns");
    const out = zoneOutOfServiceAt(rc) ?? 0;
    const share = failedAfter(rc).length / after(rc).filter((r) => r[0] < out).length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.4);
  });

  it("leaves replacements Pending with DoNotSchedule and places them with ScheduleAnyway", () => {
    expect(pendingAtEnd(caseOf(RECORDED, "spread-dns"))).toBe(2);
    expect(backToFullAt(caseOf(RECORDED, "spread-dns"))).toBeNull();
    expect(backToFullAt(caseOf(RECORDED, "spread-any"))).not.toBeNull();
    expect(modelReplacementZone(caseOf(RECORDED, "spread-dns"))).toBeNull();
    expect(modelReplacementZone(caseOf(RECORDED, "spread-any"))).not.toBeNull();
  });

  it("slows zone-a by about 300 ms until the shift", () => {
    const rc = caseOf(RECORDED, "gray-shift");
    const shift = eventAt(rc, "shift") ?? 0;
    expect(medianLatency(rc, A, 1_000, shift)).toBeGreaterThan(290);
    expect(medianLatency(rc, 1, 1_000, shift)).toBeLessThan(20);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "all-down",
      "two-zones-serve",
      "pending-vs-placed",
      "shifted",
    ]);
  });
});
