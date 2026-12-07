import { describe, expect, it } from "vitest";

import {
  barWidth,
  litCount,
  tripPosition,
} from "@/entities/pattern/catalog/chain-of-responsibility/stage";

describe("chain-of-responsibility stage", () => {
  it("lights no cell before the event and every cell by the end", () => {
    expect(litCount(4, 0.1)).toBe(0);
    expect(litCount(4, 0.8)).toBe(4);
  });

  it("grows bars to their share of the largest", () => {
    expect(barWidth(1, 2, 100, 1)).toBe(50);
  });

  it("moves each request from the sender to its stop during its own turn", () => {
    expect(tripPosition(0, 5, 2, 0)).toBe(-1);
    expect(tripPosition(0, 5, 2, 0.15)).toBe(2);
    expect(tripPosition(0, 5, 2, 0.2)).toBeUndefined();
    expect(tripPosition(1, 5, 0, 0.1)).toBeUndefined();
  });
});
