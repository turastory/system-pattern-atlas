import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/semantic-versioning/recordedRuns";
import {
  outcomeOf,
  pickOf,
  type SceneId,
} from "@/entities/pattern/catalog/semantic-versioning/simulation";

describe("semantic-versioning scenes", () => {
  it("picks the mislabelled 1.4.0 and keeps 2.0.0 out of ^1.2.0", () => {
    expect(pickOf(RECORDED.npm.mislabel)).toMatchObject({
      inRange: ["1.2.0", "1.3.0", "1.3.1", "1.4.0"],
      chosen: "1.4.0",
      upper: "2.0.0",
    });
    expect(pickOf(RECORDED.npm.major)).toMatchObject({
      inRange: ["1.2.0", "1.3.0", "1.3.1"],
      chosen: "1.3.1",
    });
  });

  it("stops ^0.2.0 before 0.3.0", () => {
    expect(pickOf(RECORDED.npm.zero)).toMatchObject({ chosen: "0.2.1", upper: "0.3.0" });
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["numbers", "caret", "mislabel", "major", "lock", "go"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
