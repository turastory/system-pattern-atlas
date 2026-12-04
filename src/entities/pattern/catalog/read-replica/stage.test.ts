import { describe, expect, it } from "vitest";

import {
  lagLabel,
  loadTone,
  percent,
  readTone,
  stripX,
} from "@/entities/pattern/catalog/read-replica/stage";

describe("read replica stage helpers", () => {
  it("places recorded ms on the strip window and clamps past its ends", () => {
    const strip = { x: 10, w: 200, from: 1_000, to: 3_000 };
    expect(stripX(strip, 1_000)).toBe(10);
    expect(stripX(strip, 2_000)).toBe(110);
    expect(stripX(strip, 9_000)).toBe(210);
    expect(stripX(strip, 0)).toBe(10);
  });

  it("colours reads behind the primary red and overloaded meters red", () => {
    expect(readTone({ phase: "lenient", at: 0, node: "r2", behind: 19 })).toBe("fail");
    expect(readTone({ phase: "lenient", at: 0, node: "r1", behind: 0 })).toBe("on");
    expect(loadTone(1.2)).toBe("fail");
    expect(loadTone(0.8)).toBe("on");
  });

  it("formats shares and lags", () => {
    expect(percent(0.856)).toBe("86%");
    expect(lagLabel(0.4)).toBe("0ms");
    expect(lagLabel(1_940.2)).toBe("1.9s");
  });
});
