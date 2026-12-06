import { describe, expect, it } from "vitest";

import { row } from "@/entities/pattern/catalog/coordinated-omission/simulation";
import { barHeight, barTone, stripX } from "@/entities/pattern/catalog/coordinated-omission/stage";

const STRIP = { x: 10, w: 300, base: 100, h: 60, maxMs: 300, durationMs: 6000 };

describe("coordinated omission stage", () => {
  it("maps time and latency onto the strip", () => {
    expect(stripX(STRIP, 0)).toBe(10);
    expect(stripX(STRIP, 3000)).toBe(160);
    expect(stripX(STRIP, 9000)).toBe(310);
    expect(barHeight(STRIP, 150)).toBe(30);
    expect(barHeight(STRIP, 0)).toBe(1);
    expect(barHeight(STRIP, 999)).toBe(60);
  });

  it("colours slow records amber and corrected ones blue", () => {
    const bars = row("corrected").bars;
    expect(barTone(bars.find((bar) => bar.isSynthetic)!)).toBe("probe");
    expect(barTone(bars.find((bar) => !bar.isSynthetic && bar.latencyMs > 50)!)).toBe("block");
    expect(barTone(bars[0]!)).toBe("on");
  });
});
