import { describe, expect, it } from "vitest";

import {
  LOGICAL_MOVED,
  RESHARD,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/sharding/simulation";
import {
  count,
  LOGICAL_AFTER,
  LOGICAL_BEFORE,
  msLabel,
  percent,
  THUMB_AFTER,
  THUMB_BEFORE,
} from "@/entities/pattern/catalog/sharding/stage";

describe("sharding stage", () => {
  it("keeps the thumbnail's rows equal to the recorded ring run", () => {
    const ring = RESHARD.find((run) => run.name === "ring")!;
    expect([...THUMB_BEFORE]).toEqual(ring.before);
    expect([...THUMB_AFTER]).toEqual(ring.after);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("draws the same logical placement the recorded run used", () => {
    expect(LOGICAL_AFTER.filter((db, i) => db !== LOGICAL_BEFORE[i])).toHaveLength(LOGICAL_MOVED);
    expect(new Set(LOGICAL_AFTER).size).toBe(5);
  });

  it("formats labels", () => {
    expect(count(159980)).toBe("159,980");
    expect(percent(0.7999)).toBe("80.0%");
    expect(msLabel(0.3634)).toBe("0.363");
    expect(msLabel(25.648)).toBe("25.6");
  });
});
