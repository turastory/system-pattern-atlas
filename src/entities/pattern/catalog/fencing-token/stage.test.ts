import { describe, expect, it } from "vitest";

import { LOCK_SCENES } from "@/entities/pattern/catalog/fencing-token/simulation";
import {
  overwrites,
  spanLabel,
  timeX,
  writeTone,
} from "@/entities/pattern/catalog/fencing-token/stage";

describe("fencing-token stage", () => {
  it("maps the run onto the axis and clamps outside it", () => {
    const scene = LOCK_SCENES.fenced;
    expect(timeX(scene, 0, 60, 340)).toBe(60);
    expect(timeX(scene, scene.endMs, 60, 340)).toBe(340);
    expect(timeX(scene, scene.endMs * 2, 60, 340)).toBe(340);
    expect(spanLabel(scene)).toBe((scene.endMs / 1000).toFixed(1));
  });

  it("colours an overwrite red, a refusal amber and other writes ink", () => {
    const plain = LOCK_SCENES.plain;
    expect(overwrites(plain, 0)).toBe(true);
    expect(writeTone(plain.clients[0].write, true)).toBe("fail");
    expect(writeTone(plain.clients[1].write, overwrites(plain, 1))).toBe("on");
    const fenced = LOCK_SCENES.fenced;
    expect(overwrites(fenced, 0)).toBe(false);
    expect(writeTone(fenced.clients[0].write, false)).toBe("block");
  });
});
