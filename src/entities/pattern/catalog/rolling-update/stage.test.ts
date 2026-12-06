import { describe, expect, it } from "vitest";

import { S1U0, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/rolling-update/simulation";
import {
  count,
  seconds,
  THUMB_READY,
  timeX,
} from "@/entities/pattern/catalog/rolling-update/stage";

describe("rolling-update stage", () => {
  it("keeps the thumbnail's ready Pods equal to the recorded run", () => {
    const n = THUMB_READY.v1.length;
    expect(THUMB_READY.v1).toEqual(S1U0.readyV1.slice(0, n));
    expect(THUMB_READY.v2).toEqual(S1U0.readyV2.slice(0, n));
    expect(THUMB_READY.rolloutMs).toBe(Math.round(S1U0.rolloutMs / 500) * 500);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });

  it("formats labels and places times", () => {
    expect(count(1064)).toBe("1,064");
    expect(seconds(12159.9)).toBe("12.2");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(timeX(10_000, -1, 0, 100)).toBe(0);
  });
});
