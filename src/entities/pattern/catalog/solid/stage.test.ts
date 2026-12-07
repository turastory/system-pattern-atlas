import { describe, expect, it } from "vitest";

import { SCENE_IDS } from "@/entities/pattern/catalog/solid/simulation";
import { beatsOf, frameAt, HOLD_MS, playMs } from "@/entities/pattern/catalog/solid/stage";

describe("solid stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const id of SCENE_IDS) {
      const length = playMs(id) + HOLD_MS;
      expect(length, id).toBeGreaterThanOrEqual(3000);
      expect(length, id).toBeLessThanOrEqual(9000);
    }
  });

  it("steps through the frames and holds the last one", () => {
    expect(frameAt("lsp", 0)).toBe(0);
    expect(frameAt("lsp", playMs("lsp") + 500)).toBe(beatsOf("lsp") - 1);
    expect(beatsOf("lsp")).toBe(5);
    expect(beatsOf("dip")).toBe(2);
  });
});
