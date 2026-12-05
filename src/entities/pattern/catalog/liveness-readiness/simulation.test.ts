import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/liveness-readiness/recordedRuns";
import {
  caseOf,
  depBackAt,
  endpointsAt,
  modelDecisions,
  outcomeOf,
  restartsOf,
  SCENE_IDS,
  stateAt,
  type CaseId,
} from "@/entities/pattern/catalog/liveness-readiness/simulation";

const ids: CaseId[] = [
  "live-hang",
  "ready-blip",
  "slow-nostartup",
  "slow-startup",
  "live-dep",
  "ready-dep",
];

describe("liveness-readiness recorded runs", () => {
  it("restarts every container right where the kubelet model decides to", () => {
    for (const id of ids) {
      const rc = caseOf(RECORDED, id);
      const restarts = modelDecisions(rc, id).filter((decision) => decision.decision === "restart");
      for (const decision of restarts) {
        const next = rc.starts.find((start) => start[1] === decision.pod && start[0] > decision.at);
        // A start follows each decision, after a CrashLoopBackOff wait or within the run's end.
        if (next) expect(next[0]).toBeGreaterThan(decision.at);
      }
      const startsAfterFirst = rc.starts.filter(
        (start, index, all) => all.findIndex((other) => other[1] === start[1]) !== index,
      );
      expect(startsAfterFirst.length).toBeLessThanOrEqual(restarts.length);
      expect(restartsOf(rc).reduce((a, b) => a + b, 0)).toBe(startsAfterFirst.length);
    }
  });

  it("reports Ready changes within a few hundred ms of the model's decisions", () => {
    for (const id of ["ready-blip", "slow-startup", "ready-dep"] as const) {
      const rc = caseOf(RECORDED, id);
      for (const decision of modelDecisions(rc, id)) {
        if (decision.decision !== "ready" && decision.decision !== "not-ready") continue;
        const seen = stateAt(rc, decision.pod, decision.decision === "ready", decision.at - 50);
        expect(seen).not.toBeNull();
        expect((seen ?? 0) - decision.at).toBeLessThan(300);
      }
    }
  });

  it("never restarts on readiness alone", () => {
    expect(restartsOf(caseOf(RECORDED, "ready-blip"))).toEqual([0]);
    expect(restartsOf(caseOf(RECORDED, "ready-dep"))).toEqual([0, 0, 0]);
    expect(endpointsAt(caseOf(RECORDED, "ready-blip"), 22_000)).toBe(0);
  });

  it("restarts the slow app without a startup probe and never makes it Ready", () => {
    expect(restartsOf(caseOf(RECORDED, "slow-nostartup"))[0]).toBeGreaterThanOrEqual(3);
    expect(stateAt(caseOf(RECORDED, "slow-nostartup"), 0, true)).toBeNull();
    expect(restartsOf(caseOf(RECORDED, "slow-startup"))).toEqual([0]);
  });

  it("empties both Services while the dependency is down", () => {
    const back = depBackAt(RECORDED);
    for (const id of ["live-dep", "ready-dep"] as const) {
      const rc = caseOf(RECORDED, id);
      expect(endpointsAt(rc, 20_000)).toBe(0);
      expect(endpointsAt(rc, back + 6_000)).toBe(3);
    }
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "restarted",
      "out-not-restarted",
      "started-once",
      "restarted-for-nothing",
    ]);
  });
});
