import { describe, expect, it } from "vitest";

import { score } from "@/snippets/test-driven-development/bowling";

const rollMany = (n: number, pins: number): number[] => Array.from({ length: n }, () => pins);

describe("bowling score", () => {
  it("scores 0 for a gutter game", () => {
    expect(score(rollMany(20, 0))).toBe(0);
  });

  it("scores 20 when every roll knocks down one pin", () => {
    expect(score(rollMany(20, 1))).toBe(20);
  });

  it("adds the next roll to a spare", () => {
    expect(score([5, 5, 3, ...rollMany(17, 0)])).toBe(16);
  });

  it("adds the next two rolls to a strike", () => {
    expect(score([10, 3, 4, ...rollMany(16, 0)])).toBe(24);
  });

  it("scores 300 for a perfect game", () => {
    expect(score(rollMany(12, 10))).toBe(300);
  });

  it("rejects a frame of more than 10 pins", () => {
    expect(() => score([6, 5, ...rollMany(18, 0)])).toThrow(RangeError);
  });

  it("rejects a roll below 0 pins", () => {
    expect(() => score([-1, 1, ...rollMany(18, 0)])).toThrow(RangeError);
  });
});
