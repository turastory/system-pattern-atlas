import { describe, expect, it } from "vitest";

import {
  perSecond,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/retry-without-backoff/simulation";
import {
  grouped,
  logHeight,
  seconds,
  THUMB_ATTEMPTS,
  timeX,
} from "@/entities/pattern/catalog/retry-without-backoff/stage";

describe("retry-without-backoff stage", () => {
  it("keeps the thumbnail's bars equal to the replayed runs", () => {
    expect(THUMB_ATTEMPTS.now).toEqual(perSecond("now").map((w) => w.attempts));
    expect(THUMB_ATTEMPTS.jitter).toEqual(perSecond("jitter").map((w) => w.attempts));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("draws log bars, time and labels", () => {
    expect(logHeight(50, 40)).toBe(0.8);
    expect(logHeight(1_000, 40)).toBe(10);
    expect(logHeight(10_000_000, 40)).toBe(40);
    expect(timeX(3_000, 0, 120)).toBe(60);
    expect(timeX(9_000, 0, 120)).toBe(120);
    expect(grouped(142_790)).toBe("142,790");
    expect(seconds(2_980)).toBe("2.98");
  });
});
