import { describe, expect, it } from "vitest";

import { DEFAULT_PARAMS, replay } from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import { cellOf, handTones } from "@/entities/pattern/catalog/shuffle-sharding/stage";

describe("shuffle sharding stage", () => {
  it("marks the hand's workers, red once crashed", () => {
    expect(handTones(replay(DEFAULT_PARAMS, 1_000), 15)).toEqual([
      "idle",
      "idle",
      "on",
      "idle",
      "idle",
      "on",
      "idle",
      "idle",
    ]);
    expect(handTones(replay(DEFAULT_PARAMS, 1_500), 15)).toEqual([
      "idle",
      "idle",
      "fail",
      "idle",
      "idle",
      "on",
      "idle",
      "idle",
    ]);
  });

  it("lays a fixed shard of 7 customers on one row of 7", () => {
    expect([14, 15, 20].map((c) => cellOf(c, 7).row)).toEqual([2, 2, 2]);
    expect(cellOf(21, 7)).toEqual({ col: 0, row: 3 });
  });
});
