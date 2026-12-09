import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/hyrums-law/recordedRuns";
import {
  breakOf,
  brokenByRelease,
  outcomeOf,
  predicted,
  type SceneId,
} from "@/entities/pattern/catalog/hyrums-law/simulation";

describe("hyrums-law scenes", () => {
  it("recomputes the recorded prediction with the snippet", () => {
    for (const row of RECORDED.population.rows) {
      const { mean, sd } = predicted(row.users);
      expect(mean.toFixed(2), String(row.users)).toBe(row.expected.toFixed(2));
      expect(sd.toFixed(2), String(row.users)).toBe(row.sd.toFixed(2));
    }
  });

  it("breaks the five consumers that read past the contract", () => {
    expect(brokenByRelease()).toEqual([
      "log-parser",
      "oldest-cheapest",
      "golden-json",
      "primary-tag",
      "js-client",
    ]);
    expect(breakOf("tag-order", "primary-tag")).toEqual({
      name: "primary-tag",
      failed: 243,
      runs: 1000,
    });
    expect(breakOf("tag-order", "has-tag")).toBeUndefined();
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["contract", "release", "population", "random", "godebug"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
