import { describe, expect, it } from "vitest";

import { formatMs, latencyY, markColor, timeX } from "@/entities/pattern/catalog/dark-launch/stage";
import { MUTED, STATE, toneColor } from "@/shared/sim/palette";

describe("dark-launch stage", () => {
  it("maps time and latency onto the chart", () => {
    expect(timeX(3000, 4000, 52, 340)).toBe(340);
    expect(latencyY(90, 180, 44, 126)).toBe(85);
    expect(latencyY(300, 180, 44, 126)).toBe(44);
    expect(formatMs(24.86)).toBe("24.9ms");
  });

  it("colours v2 answers blue and every wrong answer red", () => {
    expect(markColor("v1")).toBe(MUTED);
    expect(markColor("match")).toBe(MUTED);
    expect(markColor("v2")).toBe(STATE.probe.strong);
    expect(markColor("mismatch")).toBe(toneColor("fail"));
  });
});
