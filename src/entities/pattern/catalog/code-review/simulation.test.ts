import { describe, expect, it } from "vitest";

import {
  gateOf,
  outcomeOf,
  sizeOf,
  type SceneId,
} from "@/entities/pattern/catalog/code-review/simulation";

describe("code-review scenes", () => {
  it("sizes the big pull request and the five small ones", () => {
    expect(sizeOf("big")).toMatchObject({ files: 9, lines: 231 });
    expect(sizeOf("big").owners).toHaveLength(5);
    expect(
      (["1-migration", "2-billing", "3-api", "4-web", "5-docs"] as const).map(
        (step) => sizeOf(step).lines,
      ),
    ).toEqual([10, 90, 81, 34, 16]);
  });

  it("blocks the merge until an owner approves the latest push", () => {
    expect(gateOf("none")).toEqual([
      "approvals 0/1",
      "code owner of billing/refund.go",
      "code owner of billing/refund_test.go",
    ]);
    expect(gateOf("other")).toHaveLength(2);
    expect(gateOf("owner")).toEqual([]);
    expect(gateOf("pushed")).toHaveLength(3);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["review", "big", "small", "owners", "gate", "checks"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
