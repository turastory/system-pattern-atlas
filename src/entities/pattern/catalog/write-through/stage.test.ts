import { describe, expect, it } from "vitest";

import { secondsLabel, tickColor, timeX } from "@/entities/pattern/catalog/write-through/stage";
import { STATE, toneColor } from "@/shared/sim/palette";

describe("write-through stage", () => {
  it("maps run time onto the axis and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 1000, 60, 340)).toBe(340);
    expect(timeX(1000, -5, 60, 340)).toBe(60);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(secondsLabel(2940)).toBe("2.9");
  });

  it("draws healthy ticks in ink and the rest in their state colour", () => {
    expect(tickColor("on")).toBe(toneColor("on"));
    expect(tickColor("fail")).toBe(STATE.fail.strong);
    expect(tickColor("probe")).toBe(STATE.probe.strong);
  });
});
