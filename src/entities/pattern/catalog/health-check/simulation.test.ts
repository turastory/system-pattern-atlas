import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/health-check/recordedRuns";
import {
  after,
  B,
  caseOf,
  failedAfter,
  HOSTS,
  modelTransitions,
  outcomeOf,
  pickableWhenAllFail,
  removals,
  removedAt,
  SCENE_IDS,
  type CaseId,
} from "@/entities/pattern/catalog/health-check/simulation";

const ids: CaseId[] = [
  "crash-3",
  "crash-1",
  "flap-1",
  "flap-3",
  "local-shallow",
  "local-deep",
  "shared-closed",
  "shared-open",
];

describe("health check recorded runs", () => {
  it("sends 20 requests a second for 8 s after every fault", () => {
    for (const id of ["crash-3", "crash-1", "local-shallow", "local-deep"] as const)
      expect(after(caseOf(RECORDED, id))).toHaveLength(160);
  });

  it("takes the killed host out after unhealthy_threshold failed probes", () => {
    const slow = removedAt(caseOf(RECORDED, "crash-3"), B) ?? 0;
    const fast = removedAt(caseOf(RECORDED, "crash-1"), B) ?? 0;
    expect(slow).toBeGreaterThan(2_000);
    expect(slow).toBeLessThan(3_500);
    expect(fast).toBeLessThan(1_500);
    expect(failedAfter(caseOf(RECORDED, "crash-1")).length).toBeLessThan(
      failedAfter(caseOf(RECORDED, "crash-3")).length,
    );
  });

  it("matches Envoy with the entry's checker within one poll", () => {
    for (const id of ids) {
      const rc = caseOf(RECORDED, id);
      const envoy = rc.flags.filter((flag) => flag[0] >= 0 && flag[1] === B);
      const model = modelTransitions(rc, B);
      expect(model.map((change) => change.healthy)).toEqual(envoy.map((flag) => flag[2] === 1));
      model.forEach((change, index) => {
        const seen = envoy[index]?.[0] ?? 0;
        expect(seen - change.at).toBeGreaterThanOrEqual(0);
        expect(seen - change.at).toBeLessThan(120);
      });
    }
  });

  it("flaps with thresholds of 1 and holds with 3 and 2", () => {
    expect(removals(caseOf(RECORDED, "flap-1"), B)).toBeGreaterThan(5);
    expect(removals(caseOf(RECORDED, "flap-3"), B)).toBe(0);
    for (const id of ["flap-1", "flap-3"] as const)
      expect(failedAfter(caseOf(RECORDED, id))).toHaveLength(0);
  });

  it("removes b on the first 503 of the deep check, threshold or not", () => {
    const deep = caseOf(RECORDED, "local-deep");
    expect(deep.unhealthyThreshold).toBe(3);
    expect(removedAt(deep, B)).toBeLessThan(1_500);
    expect(removedAt(caseOf(RECORDED, "local-shallow"), B)).toBeNull();
  });

  it("fails reads only without panic mode once every host is out", () => {
    const closed = caseOf(RECORDED, "shared-closed");
    const open = caseOf(RECORDED, "shared-open");
    // Envoy answers by itself (host -1) from some point on, and no read succeeds after that.
    const firstNoHost = after(closed).find((r) => r[1] === -1)?.[0] ?? Infinity;
    const readsOk = after(closed).filter((r) => r[2] === 0 && r[3] === 200);
    expect(readsOk.every((r) => r[0] < firstNoHost)).toBe(true);
    expect(
      after(closed)
        .filter((r) => r[0] >= firstNoHost)
        .every((r) => r[3] === 503),
    ).toBe(true);
    expect(HOSTS.every((_, host) => removedAt(closed, host) !== null)).toBe(true);
    expect(failedAfter(open, 0)).toHaveLength(0);
    expect(failedAfter(open, 1)).toHaveLength(80);
    expect(pickableWhenAllFail(closed)).toEqual([]);
    expect(pickableWhenAllFail(open)).toEqual(["a", "b", "c"]);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "removed",
      "flapping",
      "removed-by-deep",
      "fail-open",
    ]);
  });
});
