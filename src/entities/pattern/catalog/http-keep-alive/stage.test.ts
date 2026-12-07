import { describe, expect, it } from "vitest";

import {
  latencyHeight,
  outcomeColor,
  timeX,
} from "@/entities/pattern/catalog/http-keep-alive/stage";
import { STATE, toneColor } from "@/shared/sim/palette";

describe("http-keep-alive stage", () => {
  it("maps time and latency onto the chart and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(latencyHeight(400, 200, 60)).toBe(60);
    expect(latencyHeight(0, 200, 60)).toBe(1.5);
  });

  it("colours requests by what their connection did", () => {
    expect(outcomeColor("reused")).toBe(STATE.probe.strong);
    expect(outcomeColor("opened")).toBe(STATE.block.strong);
    expect(outcomeColor("failed")).toBe(toneColor("fail"));
    expect(outcomeColor("resent")).not.toBe(outcomeColor("opened"));
  });
});
