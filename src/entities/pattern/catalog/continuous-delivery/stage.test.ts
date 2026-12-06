import { describe, expect, it } from "vitest";

import {
  BATCH1,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/continuous-delivery/simulation";
import {
  seconds,
  shortDigest,
  THUMB_RUNS,
  timeX,
} from "@/entities/pattern/catalog/continuous-delivery/stage";
import { firstFailure } from "@/snippets/continuous-delivery/delivery";

describe("continuous-delivery stage", () => {
  it("keeps the thumbnail's runs equal to the recorded ones", () => {
    expect(THUMB_RUNS.map((run) => run.label)).toEqual(BATCH1.map((run) => run.label));
    expect(THUMB_RUNS.map((run) => run.failAt)).toEqual(BATCH1.map((run) => firstFailure(run)));
    expect(THUMBNAIL_SCENARIO.playMs).toBe(THUMBNAIL_SCENARIO.slotMs * THUMB_RUNS.length);
    expect(THUMBNAIL_SCENARIO.periodMs).toBeLessThanOrEqual(9_000);
  });

  it("formats labels and places times", () => {
    expect(seconds(10_244)).toBe("10.2");
    expect(shortDigest("64ea8e89ea83d090")).toBe("64ea8e89");
    expect(timeX(10_000, 2_500, 0, 100)).toBe(25);
    expect(timeX(10_000, 20_000, 0, 100)).toBe(100);
  });
});
