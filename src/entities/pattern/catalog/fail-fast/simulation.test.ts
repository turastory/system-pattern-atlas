import { describe, expect, it } from "vitest";

import {
  COST_SECONDS,
  lazyProgress,
  outcomeOf,
  servedBy,
  servingAt,
  type SceneId,
} from "@/entities/pattern/catalog/fail-fast/simulation";

describe("fail-fast scenes", () => {
  it("shows the lazy run's first failure at request 52 and all nine by the end", () => {
    expect(lazyProgress(0)).toEqual({ done: 0, failed: 0 });
    expect(lazyProgress(51 / 600)).toEqual({ done: 51, failed: 0 });
    expect(lazyProgress(52 / 600)).toEqual({ done: 52, failed: 1 });
    expect(lazyProgress(1)).toEqual({ done: 600, failed: 9 });
  });

  it("stops the strict service while the exporter is away and never the tolerant one", () => {
    expect(servingAt("strict", 119)).toBe(true);
    expect(servingAt("strict", 120)).toBe(false);
    expect(servingAt("strict", 300)).toBe(true);
    expect(servedBy("strict", COST_SECONDS)).toBe(420);
    expect(servedBy("tolerant", COST_SECONDS)).toBe(600);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["lazy", "startup", "propagate", "guard", "errcheck", "optional"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
