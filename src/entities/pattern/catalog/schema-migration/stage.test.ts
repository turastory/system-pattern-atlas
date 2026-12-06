import { describe, expect, it } from "vitest";

import {
  LONG_TX,
  THUMBNAIL_SCENARIO,
  TIMEOUT,
} from "@/entities/pattern/catalog/schema-migration/simulation";
import {
  count,
  latencyHeight,
  THUMB_ATTEMPTS,
  THUMB_LONG_TX,
} from "@/entities/pattern/catalog/schema-migration/stage";

describe("schema-migration stage", () => {
  it("keeps the thumbnail's attempts equal to the recorded lock-timeout run", () => {
    expect(
      TIMEOUT.attempts.map((a) => ({ startMs: a.startMs, endMs: a.endMs, isOk: a.isOk })),
    ).toEqual(THUMB_ATTEMPTS.map((a) => ({ ...a })));
    expect(Math.abs(THUMB_LONG_TX.commitMs - LONG_TX.commitMs)).toBeLessThan(5);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_200);
  });

  it("formats labels and scales latency", () => {
    expect(count(2500)).toBe("2,500");
    expect(latencyHeight(1, 30)).toBe(0);
    expect(latencyHeight(3000, 30)).toBe(30);
    expect(latencyHeight(100, 30)).toBeCloseTo(17.25, 1);
  });
});
