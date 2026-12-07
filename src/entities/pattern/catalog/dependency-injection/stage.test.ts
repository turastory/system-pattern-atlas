import { describe, expect, it } from "vitest";

import { SCENES, type SceneId } from "@/entities/pattern/catalog/dependency-injection/simulation";
import { beatsOf, momentAt, playMs } from "@/entities/pattern/catalog/dependency-injection/stage";

describe("dependency-injection stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const id of Object.keys(SCENES) as SceneId[]) {
      const length = playMs(id) + 1800;
      expect(length, id).toBeGreaterThanOrEqual(3000);
      expect(length, id).toBeLessThanOrEqual(9000);
    }
  });

  it("counts beats up to the end and holds there", () => {
    expect(momentAt("hidden", 0)).toEqual({ done: 0, t: 0 });
    expect(momentAt("hidden", playMs("hidden") + 500)).toEqual({ done: beatsOf("hidden"), t: 1 });
    expect(beatsOf("locator")).toBe(10);
    expect(beatsOf("injected")).toBe(12);
  });
});
