import { describe, expect, it } from "vitest";

import {
  recordedAt,
  seconds,
  shown,
  stripX,
} from "@/entities/pattern/catalog/dns-resolution/stage";

describe("dns resolution stage helpers", () => {
  const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };

  it("places recorded ms on the strip and clamps past its ends", () => {
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
  });

  it("shows the items up to now inside the window", () => {
    const items = [
      [-2_000, 0],
      [-500, 0],
      [100, 1],
      [900, 1],
    ] as const;
    expect(shown(items, strip, 200)).toEqual([items[1], items[2]]);
  });

  it("maps loop time to recorded time and formats seconds", () => {
    expect(recordedAt({ from: -1_000, slow: 0.5 }, 1_000)).toBe(1_000);
    expect(seconds(5_956)).toBe("5.96s");
  });
});
