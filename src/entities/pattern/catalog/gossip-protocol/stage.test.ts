import { describe, expect, it } from "vitest";

import {
  heardBy,
  nodeIndex,
  ringPoint,
  seconds,
} from "@/entities/pattern/catalog/gossip-protocol/stage";

describe("gossip stage helpers", () => {
  it("places nodes on a ring from the top, clockwise", () => {
    const [x0, y0] = ringPoint([100, 100], 50, 0, 4);
    expect(x0).toBeCloseTo(100);
    expect(y0).toBeCloseTo(50);
    const [x1, y1] = ringPoint([100, 100], 50, 1, 4);
    expect(x1).toBeCloseTo(150);
    expect(y1).toBeCloseTo(100);
  });

  it("reads node names as ring indices and finds who heard by a time", () => {
    expect(nodeIndex("n007")).toBe(7);
    const receipts = [
      { node: "n000", ms: 0 },
      { node: "n003", ms: 200 },
      { node: "n001", ms: 400 },
    ];
    expect([...heardBy(receipts, 250)]).toEqual([0, 3]);
  });

  it("formats seconds with two decimals below one second", () => {
    expect(seconds(380.8)).toBe("0.38s");
    expect(seconds(6000.1)).toBe("6.0s");
  });
});
