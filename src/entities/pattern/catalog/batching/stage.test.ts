import { describe, expect, it } from "vitest";

import { LOAD_RUNS, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/batching/simulation";
import {
  barWidth,
  durationLabel,
  LOAD_MS,
  loadColor,
  timeX,
} from "@/entities/pattern/catalog/batching/stage";
import { STATE } from "@/shared/sim/palette";

describe("batching stage", () => {
  it("keeps the thumbnail's numbers equal to the recorded runs", () => {
    for (const [id, ms] of Object.entries(LOAD_MS))
      expect(ms, id).toBe(LOAD_RUNS[id as keyof typeof LOAD_MS].elapsedMs);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("draws bars and time on the axis", () => {
    expect(barWidth(19.3, 4821.1, 270)).toBe(1.5);
    expect(barWidth(9000, 4821.1, 270)).toBe(270);
    expect(timeX(60, 30, 8, 344)).toBe(176);
    expect(durationLabel(4821.1)).toEqual({ value: "4.8", unit: "s" });
    expect(durationLabel(120.6)).toEqual({ value: "121", unit: "ms" });
    expect(loadColor(true)).toBe(STATE.probe.strong);
  });
});
