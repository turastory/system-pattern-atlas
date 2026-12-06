import { describe, expect, it } from "vitest";

import {
  answerColor,
  cellXY,
  timeX,
  TTFB_MAX_MS,
  ttfbHeight,
} from "@/entities/pattern/catalog/cdn/stage";
import { STATE, toneColor } from "@/shared/sim/palette";

describe("cdn stage", () => {
  it("maps time and TTFB onto the chart and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(ttfbHeight(TTFB_MAX_MS * 2, 80)).toBe(80);
    expect(ttfbHeight(0, 80)).toBe(1.5);
  });

  it("lays cells out row by row", () => {
    expect(cellXY(0, 20, 7, 10, 40)).toEqual({ x: 10, y: 40 });
    expect(cellXY(21, 20, 7, 10, 40)).toEqual({ x: 17, y: 47 });
  });

  it("colours requests by who answered", () => {
    expect(answerColor("hit")).toBe(STATE.probe.strong);
    expect(answerColor("miss")).toBe(STATE.block.strong);
    expect(answerColor("old")).toBe(toneColor("fail"));
    expect(answerColor("shield")).not.toBe(answerColor("hit"));
  });
});
