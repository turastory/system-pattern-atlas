import { describe, expect, it } from "vitest";

import {
  frameAt,
  periodMs,
  playMs,
  SCENES,
  SERVICES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type SceneId,
} from "@/entities/pattern/catalog/distributed-monolith/simulation";

const ids = Object.keys(SCENES) as SceneId[];
const end = (scene: SceneId) => frameAt(scene, playMs(scene));
/** Services marked deploying (probe) in each beat. */
const deploying = (scene: SceneId) =>
  SCENES[scene].map((_, index) =>
    SERVICES.filter((service) => frameAt(scene, index * 900 + 1).tones[service] === "probe"),
  );

describe("distributed-monolith scene timelines", () => {
  it("loops every scene in about 3 to 9 seconds", () => {
    for (const scene of ids) {
      expect(periodMs(scene), scene).toBeGreaterThanOrEqual(3_000);
      expect(periodMs(scene), scene).toBeLessThanOrEqual(9_000);
    }
  });

  it("deploys one service for an internal change and all five for a shared field", () => {
    expect(deploying("split").filter((group) => group.length > 0)).toEqual([["payment"]]);
    expect(deploying("lockstep").filter((group) => group.length > 0)).toEqual([[...SERVICES]]);
    expect(Object.values(end("lockstep").versions)).toEqual(SERVICES.map(() => "v2"));
  });

  it("ships the bounded contract change one service per release", () => {
    expect(deploying("bounded").filter((group) => group.length > 0)).toEqual([
      ["payment"],
      ["order"],
      ["payment"],
    ]);
    expect(end("bounded").versions).toMatchObject({ order: "v2", payment: "v2", notify: "v1" });
  });

  it("fails the order when notify is down only in the synchronous scene", () => {
    expect(end("chain").tones).toMatchObject({ order: "fail", notify: "fail" });
    expect(end("async").tones.order).toBeUndefined();
    expect(end("async").tones).toMatchObject({ notify: "fail", queue: "block" });
  });

  it("holds the thumbnail still on the lockstep deploy", () => {
    expect(THUMBNAIL_SCENE).toBe("lockstep");
    const still = frameAt(THUMBNAIL_SCENE, THUMBNAIL_SCENARIO.stillAtMs);
    for (const service of SERVICES) expect(still.tones[service]).toBe("probe");
  });
});
