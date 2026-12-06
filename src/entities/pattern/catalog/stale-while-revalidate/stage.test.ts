import { describe, expect, it } from "vitest";

import {
  answerColor,
  LATENCY_MAX_MS,
  latencyHeight,
  secondsLabel,
  timeX,
} from "@/entities/pattern/catalog/stale-while-revalidate/stage";
import { STATE, toneColor } from "@/shared/sim/palette";

describe("stale-while-revalidate stage", () => {
  it("maps time and latency onto the chart and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(latencyHeight(LATENCY_MAX_MS * 2, 80)).toBe(80);
    expect(latencyHeight(0, 80)).toBe(1.5);
    expect(secondsLabel(8500)).toBe("8.5");
    expect(secondsLabel(9000)).toBe("9");
  });

  it("colours requests by how they were answered", () => {
    expect(answerColor("stale")).toBe(STATE.probe.strong);
    expect(answerColor("origin")).toBe(STATE.block.strong);
    expect(answerColor("error")).toBe(toneColor("fail"));
  });
});
