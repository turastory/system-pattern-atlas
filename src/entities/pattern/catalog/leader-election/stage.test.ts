import { describe, expect, it } from "vitest";

import { SCENES } from "@/entities/pattern/catalog/leader-election/simulation";
import {
  bandTone,
  isStrip,
  spanLabel,
  timeX,
} from "@/entities/pattern/catalog/leader-election/stage";

describe("leader-election stage", () => {
  it("maps the drawn window onto the timeline and clamps outside it", () => {
    const scene = SCENES.lease;
    expect(timeX(scene, scene.startMs, 60, 340)).toBe(60);
    expect(timeX(scene, scene.endMs, 60, 340)).toBe(340);
    expect(timeX(scene, scene.endMs + 1000, 60, 340)).toBe(340);
    expect(timeX(scene, scene.startMs - 1000, 60, 340)).toBe(60);
  });

  it("colours bands by role", () => {
    expect(bandTone("leader")).toBe("probe");
    expect(bandTone("stale")).toBe("fail");
    expect(bandTone("killed")).toBe("block");
    expect(isStrip("leader")).toBe(true);
    expect(isStrip("stopped")).toBe(false);
    expect(spanLabel(SCENES.lease)).toBe(
      ((SCENES.lease.endMs - SCENES.lease.startMs) / 1000).toFixed(1),
    );
  });
});
