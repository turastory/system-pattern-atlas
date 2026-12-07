import { describe, expect, it } from "vitest";

import { backendFill, legAt, timeX } from "@/entities/pattern/catalog/reverse-proxy/stage";
import { INK } from "@/shared/sim/palette";

describe("reverse-proxy stage", () => {
  it("maps time onto the axis and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 500, 60, 340)).toBe(200);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
  });

  it("moves each request client to proxy to backend in turn", () => {
    expect(legAt(0, 3, 0)).toBe(0);
    expect(legAt(0, 3, 0.25)).toBe(1);
    expect(legAt(0, 3, 1)).toBe(2);
    expect(legAt(2, 3, 0.5)).toBe(0);
    expect(legAt(2, 3, 1)).toBe(2);
  });

  it("tells the two backends apart without a state colour", () => {
    expect(backendFill("a")).toBe(INK);
    expect(backendFill("b")).not.toBe(INK);
  });
});
