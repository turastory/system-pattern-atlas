import { describe, expect, it } from "vitest";

import { INCIDENT, METRICS } from "@/entities/pattern/catalog/three-pillars/simulation";
import {
  humanBytes,
  linePoints,
  scaleX,
  shortId,
  THUMB_INCIDENT,
  THUMB_P99,
  THUMB_TIMING,
} from "@/entities/pattern/catalog/three-pillars/stage";

describe("three-pillars stage", () => {
  it("keeps the thumbnail's series equal to the recorded one", () => {
    expect(THUMB_P99).toEqual(METRICS.shopP99);
    expect(THUMB_INCIDENT).toEqual([
      Math.round(INCIDENT.fromMs / 1000),
      Math.round(INCIDENT.toMs / 1000),
    ]);
    expect(THUMB_TIMING.periodMs).toBeLessThanOrEqual(9_000);
  });

  it("places points and formats labels", () => {
    expect(scaleX(50, 0, 100, 0, 200)).toBe(100);
    expect(scaleX(150, 0, 100, 0, 200)).toBe(200);
    const box = { x0: 0, x1: 100, y0: 0, y1: 50, t0: 0, t1: 100, vMax: 0.5 };
    expect(
      linePoints(
        [
          [0, 0],
          [50, 0.25],
          [100, 0.5],
        ],
        60,
        box,
      ),
    ).toBe("0.0,50.0 50.0,25.0");
    expect(humanBytes(107_140)).toBe("107.1 KB");
    expect(humanBytes(5_744_083)).toBe("5.74 MB");
    expect(shortId("ae771bfb73ac83287cc5e3ae77c52a56")).toBe("ae771bfb");
  });
});
