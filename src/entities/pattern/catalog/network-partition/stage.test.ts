import { describe, expect, it } from "vitest";

import { SCENES } from "@/entities/pattern/catalog/network-partition/simulation";
import {
  bandTone,
  clampCenter,
  isStrip,
  opTone,
  rowStarts,
  spanLabel,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/network-partition/stage";

describe("network-partition stage", () => {
  it("maps the drawn window onto the timeline and clamps outside it", () => {
    const scene = SCENES.full;
    expect(timeX(scene, scene.startMs, 60, 340)).toBe(60);
    expect(timeX(scene, scene.endMs, 60, 340)).toBe(340);
    expect(timeX(scene, scene.endMs + 1000, 60, 340)).toBe(340);
  });

  it("keeps a label inside the stage", () => {
    expect(clampCenter(340, 60, 40, 344)).toBe(314);
    expect(clampCenter(10, 60, 40, 344)).toBe(70);
    expect(textWidth("리더", 10)).toBe(20);
    expect(rowStarts(["ab", "c"], 8, 14, 10)).toEqual([8, 34]);
  });

  it("colours requests by outcome and bands by kind", () => {
    const [minority] = SCENES.full.ops;
    expect(opTone(minority!, "running")).toBe("on");
    expect(opTone(minority!, "done")).toBe("fail");
    expect(bandTone("leader")).toBe("probe");
    expect(bandTone("noLeader")).toBe("fail");
    expect(bandTone("cut")).toBe("block");
    expect(isStrip("leader")).toBe(true);
    expect(isStrip("cut")).toBe(false);
    expect(Number(spanLabel(SCENES.clientView))).toBeGreaterThan(3000);
  });
});
