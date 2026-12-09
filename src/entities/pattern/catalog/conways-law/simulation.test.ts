import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/conways-law/recordedRuns";
import {
  countKinds,
  edgeKind,
  outcomeOf,
  recomputedCost,
  type SceneId,
} from "@/entities/pattern/catalog/conways-law/simulation";

const SCENE_IDS: SceneId[] = ["layer", "domain", "detour", "chat", "reorg"];

describe("conways-law scenes", () => {
  it("colours the layer organization's interfaces between layers", () => {
    expect(countKinds("layer")).toEqual({
      internal: 3,
      interface: 6,
      detour: 0,
      mismatch: 0,
      violation: 0,
    });
    expect(edgeKind("layer", ["order/api", "catalog/api"])).toBe("internal");
  });

  it("marks the detour and the reorganization's leftovers", () => {
    expect(countKinds("detour")).toMatchObject({ interface: 2, detour: 1 });
    expect(countKinds("reorg")).toMatchObject({ mismatch: 2, violation: 1 });
    expect(edgeKind("reorg", ["payment/api", "catalog/api"])).toBe("violation");
    expect(edgeKind("reorg", ["payment/api", "order/api"])).toBe("detour");
  });

  it("recomputes each recorded propagation cost with the snippet", () => {
    for (const scene of SCENE_IDS) {
      const recorded =
        RECORDED.runs[scene === "chat" ? "domainChat" : scene === "detour" ? "domain" : scene];
      expect(recomputedCost(scene).toFixed(4), scene).toBe(recorded.propagationCost.toFixed(4));
    }
  });

  it("ends every scene as its chapter says", () => {
    for (const scene of SCENE_IDS) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
