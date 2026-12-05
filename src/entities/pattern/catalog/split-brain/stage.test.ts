import { describe, expect, it } from "vitest";

import { SCENES } from "@/entities/pattern/catalog/split-brain/simulation";
import {
  bandTone,
  isStrip,
  opTone,
  spanLabel,
  timeX,
} from "@/entities/pattern/catalog/split-brain/stage";

describe("split-brain stage", () => {
  it("maps the drawn window onto the timeline and clamps outside it", () => {
    const scene = SCENES.split;
    expect(timeX(scene, scene.startMs, 60, 340)).toBe(60);
    expect(timeX(scene, scene.endMs, 60, 340)).toBe(340);
    expect(timeX(scene, scene.endMs + 1000, 60, 340)).toBe(340);
    expect(timeX(scene, -10, 60, 340)).toBe(60);
  });

  it("colours bands by role and the fenced write by outcome", () => {
    expect(bandTone("master")).toBe("probe");
    expect(bandTone("lease")).toBe("probe");
    expect(bandTone("noLeader")).toBe("fail");
    expect(bandTone("cut")).toBe("block");
    expect(bandTone("replica")).toBe("idle");
    expect(isStrip("master")).toBe(true);
    expect(isStrip("stopped")).toBe(false);
    const stale = SCENES.fence.ops.find((op) => op.lane === "A")!;
    expect(opTone(stale, "running")).toBe("on");
    expect(opTone(stale, "done")).toBe("block");
    expect(spanLabel(SCENES.split)).toBe(
      ((SCENES.split.endMs - SCENES.split.startMs) / 1000).toFixed(1),
    );
  });
});
