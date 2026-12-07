import { describe, expect, it } from "vitest";

import { SCENE_IDS } from "@/entities/pattern/catalog/template-method/simulation";
import {
  beatsOf,
  frameAt,
  HOLD_MS,
  playMs,
} from "@/entities/pattern/catalog/template-method/stage";

describe("template-method stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const id of SCENE_IDS) {
      const length = playMs(id) + HOLD_MS;
      expect(length, id).toBeGreaterThanOrEqual(3000);
      expect(length, id).toBeLessThanOrEqual(9000);
    }
  });

  it("steps through the frames and holds the last one", () => {
    expect(frameAt("fix", 0)).toBe(0);
    expect(frameAt("fix", playMs("fix") + 500)).toBe(beatsOf("fix") - 1);
    expect(beatsOf("fix")).toBe(7);
    expect(beatsOf("copied")).toBe(5);
  });
});
