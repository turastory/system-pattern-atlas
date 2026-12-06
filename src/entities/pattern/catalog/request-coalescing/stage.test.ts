import { describe, expect, it } from "vitest";

import {
  answerColor,
  axisLabel,
  callColor,
  rowY,
  timeX,
} from "@/entities/pattern/catalog/request-coalescing/stage";
import { STATE, toneColor } from "@/shared/sim/palette";

describe("request-coalescing stage", () => {
  it("maps time and rows onto the chart", () => {
    expect(timeX(1000, -5, 60, 340)).toBe(60);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(rowY(49, 50, 40, 136, 2.6)).toBeCloseTo(136);
    expect(rowY(3, 4, 40, 136, 2.6)).toBeCloseTo(47.8);
    expect(rowY(0, 1, 40, 136, 2.6)).toBe(40);
    expect(axisLabel(3500)).toEqual({ value: "3.5", unit: "s" });
    expect(axisLabel(250)).toEqual({ value: "250", unit: "ms" });
  });

  it("colours requests by how they were answered", () => {
    expect(answerColor("own")).toBe(STATE.block.strong);
    expect(answerColor("joined")).toBe(STATE.probe.strong);
    expect(answerColor("error")).toBe(toneColor("fail"));
    expect(callColor(false)).toBe(STATE.fail.strong);
  });
});
