import { describe, expect, it } from "vitest";

import {
  coverage,
  outcomeOf,
  passed,
  verifiedBy,
  type SceneId,
} from "@/entities/pattern/catalog/contract-testing/simulation";

describe("contract-testing scenes", () => {
  it("verifies the releases one after another", () => {
    expect(verifiedBy(0)).toEqual([]);
    expect(verifiedBy(0.5)).toEqual(["v1", "v2"]);
    expect(verifiedBy(1)).toEqual(["v1", "v2", "v3", "v4"]);
  });

  it("fails Pact verification only for the release that renamed totalCents", () => {
    expect(passed("v1", "pact_verify")).toBe(true);
    expect(passed("v2", "pact_verify")).toBe(false);
    expect(passed("v4", "pact_verify")).toBe(true);
    expect(passed("v4", "real_call")).toBe(false);
  });

  it("covers one of the consumer's two calls", () => {
    expect(coverage()).toEqual({ covered: 1, calls: 2 });
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["stub", "real", "stubcheck", "pact", "gap"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
