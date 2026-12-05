import { describe, expect, it } from "vitest";

import {
  homeSide,
  maxSafeUtilization,
  survivorUtilization,
} from "@/snippets/active-active/activeActive";

describe("survivorUtilization", () => {
  it("doubles the load on the survivor of two equal sides", () => {
    expect(survivorUtilization([0.3, 0.3], 1)).toBeCloseTo(0.6);
    expect(survivorUtilization([0.6, 0.6], 1)).toBeCloseTo(1.2);
  });

  it("spreads a lost side over the rest", () => {
    expect(survivorUtilization([0.6, 0.6, 0.6], 1)).toBeCloseTo(0.9);
    expect(survivorUtilization([0.5, 0.5], 2)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("maxSafeUtilization", () => {
  it("is half for two sides and two thirds for three", () => {
    expect(maxSafeUtilization(2)).toBe(0.5);
    expect(maxSafeUtilization(3)).toBeCloseTo(2 / 3);
    expect(maxSafeUtilization(1)).toBe(0);
  });
});

describe("homeSide", () => {
  it("gives a key the same home every time and spreads keys over the sides", () => {
    const sides = ["a", "b"] as const;
    expect(homeSide("user:1", sides)).toBe(homeSide("user:1", sides));
    const homes = new Set(Array.from({ length: 20 }, (_, i) => homeSide(`user:${i + 1}`, sides)));
    expect(homes).toEqual(new Set(sides));
  });

  it("matches the recorded run: user:1 on b, user:2 on a", () => {
    expect(homeSide("user:1", ["a", "b"])).toBe("b");
    expect(homeSide("user:2", ["a", "b"])).toBe("a");
  });

  it("refuses an empty side list", () => {
    expect(() => homeSide("user:1", [])).toThrow();
  });
});
