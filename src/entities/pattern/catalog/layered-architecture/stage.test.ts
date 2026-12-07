import { describe, expect, it } from "vitest";

import { SCENES, type Scene } from "@/entities/pattern/catalog/layered-architecture/simulation";
import {
  layout,
  momentAt,
  pathPoints,
  playMs,
  type Frame,
} from "@/entities/pattern/catalog/layered-architecture/stage";

const FRAME: Frame = { x: 92, w: 250, top: 40, bandH: 36, gap: 10, dbW: 76 };

describe("layered-architecture stage", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const scene of Object.values(SCENES) as Scene[]) {
      const length = playMs(scene) + 1800;
      expect(length).toBeGreaterThanOrEqual(3000);
      expect(length).toBeLessThanOrEqual(9000);
    }
  });

  it("steps through beats and stops at the end", () => {
    const scene: Scene = SCENES.layered;
    expect(momentAt(scene, 0)).toEqual({ done: 0, current: { index: 0, t: 0 } });
    expect(momentAt(scene, playMs(scene))).toEqual({ done: scene.beats.length, current: null });
  });

  it("keeps boxes of a band apart and inside the frame", () => {
    for (const scene of Object.values(SCENES) as Scene[]) {
      const rects = Object.values(layout(scene, FRAME));
      for (const rect of rects) {
        expect(rect.x).toBeGreaterThanOrEqual(FRAME.x);
        expect(rect.x + rect.w).toBeLessThanOrEqual(FRAME.x + FRAME.w + 0.001);
      }
      for (const [i, a] of rects.entries())
        for (const b of rects.slice(i + 1)) {
          const apart =
            a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart).toBe(true);
        }
    }
  });

  it("sends a skipping call down the free column, clear of the business boxes", () => {
    const scene: Scene = SCENES.open;
    const points = pathPoints(scene, FRAME, ["controller", "repository", "db"]);
    const business = Object.entries(layout(scene, FRAME)).filter(([id]) =>
      scene.boxes.some((box) => box.id === id && box.band === "business"),
    );
    const x = points[0]?.[0] ?? 0;
    expect(points[1]?.[0]).toBe(x);
    for (const [, rect] of business) expect(x < rect.x || x > rect.x + rect.w).toBe(true);
  });
});
