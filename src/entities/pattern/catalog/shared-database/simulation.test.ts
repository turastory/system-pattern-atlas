import { describe, expect, it } from "vitest";

import {
  frameAt,
  periodMs,
  playMs,
  SCENES,
  type SceneId,
} from "@/entities/pattern/catalog/shared-database/simulation";

const ids = Object.keys(SCENES) as SceneId[];
const end = (scene: SceneId) => frameAt(scene, playMs(scene)).tones;

describe("shared-database scene timelines", () => {
  it("loops every scene in about 3 to 9 seconds", () => {
    for (const scene of ids) {
      expect(periodMs(scene), scene).toBeGreaterThanOrEqual(3_000);
      expect(periodMs(scene), scene).toBeLessThanOrEqual(9_000);
    }
  });

  it("ends each scene in the state its chapter describes", () => {
    expect(end("shared")).toEqual({});
    expect(end("rename")).toMatchObject({ order: "fail", billing: "fail" });
    expect(end("rename").customer).toBeUndefined();
    expect(end("typeChange")).toMatchObject({ order: "block", billing: "block" });
    expect(end("lock")).toMatchObject({ db: "block", order: "fail" });
    expect(end("perService").order).toBeUndefined();
    expect(end("perService").billing).toBeUndefined();
  });

  it("sends the rename's errors only to the readers of the renamed column", () => {
    const errors = SCENES.rename.filter((beat) => beat.mark === "x").map((beat) => beat.wire);
    expect(errors).toEqual(["order-db", "billing-db"]);
  });

  it("holds the last beat once the run ends", () => {
    const frame = frameAt("rename", playMs("rename") + 500);
    expect(frame.ended).toBe(true);
    expect(frame.index).toBe(SCENES.rename.length - 1);
    expect(frameAt("rename", 0)).toMatchObject({ index: 0, t: 0, ended: false });
  });
});
