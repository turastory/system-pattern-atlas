import { describe, expect, it } from "vitest";

import {
  nextZone,
  placeReplicas,
  worstZoneLossShare,
  type Zone,
} from "@/snippets/multi-az/zoneSpread";

const zones = (a: number, b: number, c: number, aSchedulable = true): Zone[] => [
  { name: "zone-a", pods: a, schedulable: aSchedulable },
  { name: "zone-b", pods: b, schedulable: true },
  { name: "zone-c", pods: c, schedulable: true },
];

describe("zone topology spread", () => {
  it("spreads 6 replicas 2, 2, 2 with maxSkew 1", () => {
    expect(placeReplicas(zones(0, 0, 0), 6, 1).zones.map((zone) => zone.pods)).toEqual([2, 2, 2]);
  });

  it("follows the docs example: with 2, 2 and 1 the next pod goes to the zone with 1", () => {
    expect(nextZone(zones(2, 2, 1), 1)).toBe("zone-c");
  });

  it("leaves replacements Pending under DoNotSchedule once zone-a is lost", () => {
    const result = placeReplicas(zones(0, 2, 2, false), 2, 1, "DoNotSchedule");
    expect(result.pending).toBe(2);
  });

  it("places replacements in the zones left under ScheduleAnyway", () => {
    const result = placeReplicas(zones(0, 2, 2, false), 2, 1, "ScheduleAnyway");
    expect(result.pending).toBe(0);
    expect(result.zones.map((zone) => zone.pods)).toEqual([0, 3, 3]);
  });

  it("keeps two thirds of the pods through the loss of one zone of three", () => {
    expect(worstZoneLossShare(zones(2, 2, 2))).toBeCloseTo(2 / 3);
    expect(worstZoneLossShare(zones(6, 0, 0))).toBe(0);
  });
});
