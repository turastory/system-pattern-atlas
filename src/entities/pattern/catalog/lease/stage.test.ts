import { describe, expect, it } from "vitest";

import { SCENES } from "@/entities/pattern/catalog/lease/simulation";
import { bandTone, isStrip, spanLabel, timeX } from "@/entities/pattern/catalog/lease/stage";

describe("lease stage", () => {
  it("maps the drawn window onto the timeline and clamps outside it", () => {
    const scene = SCENES.send;
    expect(timeX(scene, scene.startMs, 60, 340)).toBe(60);
    expect(timeX(scene, scene.endMs, 60, 340)).toBe(340);
    expect(timeX(scene, scene.endMs + 1000, 60, 340)).toBe(340);
    expect(timeX(scene, scene.startMs - 1000, 60, 340)).toBe(60);
  });

  it("colours bands by what they mean", () => {
    expect(bandTone("lease")).toBe("probe");
    expect(bandTone("stale")).toBe("fail");
    expect(bandTone("stall")).toBe("block");
    expect(isStrip("key")).toBe(true);
    expect(isStrip("dropped")).toBe(false);
    expect(spanLabel(SCENES.send)).toBe(
      ((SCENES.send.endMs - SCENES.send.startMs) / 1000).toFixed(1),
    );
  });
});
