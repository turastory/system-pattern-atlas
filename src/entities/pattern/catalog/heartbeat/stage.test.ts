import { describe, expect, it } from "vitest";

import {
  seconds,
  shownArrivals,
  silenceAt,
  stripX,
} from "@/entities/pattern/catalog/heartbeat/stage";

describe("heartbeat stage helpers", () => {
  const strip = { x: 10, w: 200, from: -1_000, to: 1_000 };

  it("places recorded ms on the strip window and clamps past its ends", () => {
    expect(stripX(strip, -1_000)).toBe(10);
    expect(stripX(strip, 0)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
    expect(stripX(strip, -5_000)).toBe(10);
  });

  it("shows the heartbeats received so far inside the window", () => {
    expect(shownArrivals([-2_000, -500, 100, 900], strip, 200)).toEqual([-500, 100]);
  });

  it("measures the silence since the last heartbeat and formats seconds", () => {
    expect(silenceAt([-200, -100], 50)).toBe(150);
    expect(silenceAt([100], 50)).toBe(0);
    expect(seconds(298.6)).toBe("0.30s");
  });
});
