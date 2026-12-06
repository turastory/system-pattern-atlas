import { describe, expect, it } from "vitest";

import {
  formatUs,
  latencyY,
  markColor,
  markOf,
  timeX,
} from "@/entities/pattern/catalog/feature-flag/stage";
import { MUTED, STATE, toneColor } from "@/shared/sim/palette";

describe("feature-flag stage", () => {
  it("maps time and latency onto the chart", () => {
    expect(timeX(3000, -5, 40, 340)).toBe(40);
    expect(timeX(3000, 1500, 40, 340)).toBe(190);
    expect(latencyY(0, 20, 44, 172)).toBe(172);
    expect(latencyY(200, 20, 44, 172)).toBe(44);
    expect(formatUs(2)).toBe("2µs");
    expect(formatUs(15_798)).toBe("15.8ms");
  });

  it("colours a request by the path that answered", () => {
    expect(markOf({ status: 500, variant: "new" })).toBe("error");
    expect(markOf({ status: 200, variant: "old" })).toBe("old");
    expect(markColor("old")).toBe(MUTED);
    expect(markColor("new")).toBe(STATE.probe.strong);
    expect(markColor("error")).toBe(toneColor("fail"));
  });
});
