import { describe, expect, it } from "vitest";

import {
  DEBUG,
  ROLLBACK,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/mitigate-first/simulation";
import {
  count,
  seconds,
  THUMB_FAILED,
  timeX,
} from "@/entities/pattern/catalog/mitigate-first/stage";

const failed = (run: typeof DEBUG) => run.e500.map((n, i) => n + run.e503[i]! + run.other[i]!);

describe("mitigate-first stage", () => {
  it("keeps the thumbnail's failures equal to the recorded runs", () => {
    const n = THUMB_FAILED.debug.length;
    expect(n).toBe(100);
    expect(THUMB_FAILED.debug).toEqual(failed(DEBUG).slice(0, n));
    expect(THUMB_FAILED.rollback).toEqual(failed(ROLLBACK).slice(0, n));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });

  it("formats labels and places times", () => {
    expect(count(15200)).toBe("15,200");
    expect(seconds(38230)).toBe("38.2");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(timeX(10_000, 20_000, 0, 100)).toBe(100);
  });
});
